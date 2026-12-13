-- Aplicar en una transacción. Solo las funciones de trigger y el servidor
-- pueden modificar las columnas derivadas y las tablas privadas.
create schema if not exists roomia_private;
revoke all on schema roomia_private from public, anon, authenticated;
grant usage on schema roomia_private to authenticated;
-- No permitir que al borrar una habitación se borren reservas y cobros.
alter table public.reservations drop constraint if exists reservations_roomid_fkey;
alter table public.reservations add constraint reservations_roomid_fkey foreign key(roomid) references public.rooms(id) on delete restrict;
alter table public.reservations drop constraint if exists reservations_hotelid_fkey;
alter table public.reservations add constraint reservations_hotelid_fkey foreign key(hotelid) references public.hotels(id) on delete restrict;
alter table public.messages add column if not exists recipientid text;
alter table public.messages add column if not exists channel text not null default 'legacy';
alter table public.logs add column if not exists hotelid text;
alter table public.logs add column if not exists actor_id text;
alter table public.reservations add column if not exists authorized_cents bigint;
alter table public.reservations drop constraint if exists reservations_guestid_fkey;
alter table public.reservations add constraint reservations_guestid_fkey foreign key(guestid) references public.users(id) on delete restrict;
alter table public.subscriptions drop constraint if exists subscriptions_owner_id_fkey;
alter table public.subscriptions add constraint subscriptions_owner_id_fkey foreign key(owner_id) references public.users(id) on delete restrict;

create or replace function public.get_my_role() returns text language sql stable security definer set search_path='' as $$
 select coalesce((select rol from public.users where id=auth.uid()::text and estado='activo'),'anon')
$$;
create or replace function public.es_personal_o_servidor()
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select
    current_setting('role',true) in ('service_role','none','postgres')
    or public.get_my_role() = any (array['super_admin', 'hotel_admin', 'recepcionista']);
$function$;

create or replace function roomia_private.admin(h text) returns boolean language sql stable set search_path='' as $$
 select public.get_my_role() in ('super_admin','hotel_admin') and public.es_personal_del_hotel(h)
$$;

-- No inferir pertenencia a partir de metadatos editables.
create or replace function roomia_private.linked_guest(g text,h text) returns boolean language sql stable security definer set search_path='' as $$
 select public.es_personal_del_hotel(h) and exists (
   select from public.users u where u.id=g and u.rol='cliente' and
    (u.hotelid=h or exists(select from public.reservations r where r.guestid=g and r.hotelid=h)))
$$;
create or replace function roomia_private.profile_visible(g text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.reservations r where r.guestid=g and public.es_personal_del_hotel(r.hotelid))
$$;
do $$
declare p record;
begin
 for p in select * from pg_policies where schemaname='public' and tablename in
 ('users','hotel_owners','reservations','transactions','logs','messages') loop
   execute format('drop policy %I on public.%I',p.policyname,p.tablename);
 end loop;
end $$;
revoke delete on public.users from authenticated;
create policy profile_read on public.users for select to authenticated using (
 id=auth.uid()::text or public.get_my_role()='super_admin' or
 (rol='cliente' and (public.es_personal_del_hotel(hotelid) or roomia_private.profile_visible(id)))
 or (rol='recepcionista' and roomia_private.admin(hotelid)));
create policy profile_create on public.users for insert to authenticated with check (
 public.get_my_role()='super_admin' or (rol='cliente' and estado='activo' and
 ((id=auth.uid()::text and hotelid is null) or (id like 'usr-%' and public.es_personal_del_hotel(hotelid)))));
create policy profile_edit on public.users for update to authenticated using (
 public.get_my_role()='super_admin' or id=auth.uid()::text or
 (rol='cliente' and id like 'usr-%' and public.es_personal_del_hotel(hotelid)))
 with check (public.get_my_role()='super_admin' or id=auth.uid()::text or
 (rol='cliente' and id like 'usr-%' and public.es_personal_del_hotel(hotelid)));

create or replace function public.prevent_user_privilege_escalation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.id is distinct from old.id then raise exception 'ID inmutable'; end if;
 if current_setting('role',true)='authenticated' and public.get_my_role()<>'super_admin'
    and (new.rol,new.hotelid,new.estado) is distinct from (old.rol,old.hotelid,old.estado)
 then raise exception 'Cambio de privilegios no autorizado'; end if;
 return new;
end $$;
-- Los hoteles con reservas no pueden eliminarse en cascada.
create policy owner_scope on public.hotel_owners for all to authenticated
 using(roomia_private.admin(hotel_id)) with check(roomia_private.admin(hotel_id));
drop policy if exists property_details_gestion_admin on public.property_details;
create policy property_details_gestion_admin on public.property_details for all to authenticated
 using(roomia_private.admin(hotel_id)) with check(roomia_private.admin(hotel_id));
drop policy if exists rooms_gestion_personal on public.rooms;
create policy rooms_gestion_personal on public.rooms for all to authenticated
 using(public.es_personal_del_hotel(hotelid)) with check(public.es_personal_del_hotel(hotelid));
drop policy if exists price_variations_gestion_personal on public.room_price_variations;
create policy price_variations_gestion_personal on public.room_price_variations for all to authenticated
 using(public.es_personal_del_hotel(hotel_id)) with check(public.es_personal_del_hotel(hotel_id)
 and exists(select from public.rooms r where r.id=room_id and r.hotelid=hotel_id));

create policy booking_read on public.reservations for select to authenticated
 using((public.get_my_role()='cliente' and guestid=auth.uid()::text) or public.es_personal_del_hotel(hotelid));
create policy booking_insert on public.reservations for insert to authenticated
 with check((public.get_my_role()='cliente' and guestid=auth.uid()::text)
 or roomia_private.linked_guest(guestid,hotelid) or public.get_my_role()='super_admin');
create policy booking_update on public.reservations for update to authenticated
 using((public.get_my_role()='cliente' and guestid=auth.uid()::text) or public.es_personal_del_hotel(hotelid))
 with check((public.get_my_role()='cliente' and guestid=auth.uid()::text) or public.es_personal_del_hotel(hotelid));
create policy booking_delete on public.reservations for delete to authenticated using(roomia_private.admin(hotelid));
create policy transaction_read on public.transactions for select to authenticated
 using(exists(select from public.reservations r where r.id=reservationid));
create policy transaction_write on public.transactions for all to authenticated
 using(exists(select from public.reservations r where r.id=reservationid and public.es_personal_del_hotel(r.hotelid)))
 with check(exists(select from public.reservations r where r.id=reservationid and public.es_personal_del_hotel(r.hotelid)));

-- No hay historial fiable de destinatarios en los textos antiguos. Conservarlo
-- en cuarentena hasta revisar la procedencia, nunca interpretar etiquetas.
create or replace function roomia_private.message_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare u public.users;
begin
 select * into strict u from public.users where id=auth.uid()::text and estado='activo';
 new.senderid:=u.id; new.senderrole:=u.rol; new.sendername:=concat_ws(' ',u.nombre,u.apellido);
 new.created_at:=clock_timestamp(); new."timestamp":=to_char(new.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'); new.read:=false;
 if not exists(select from public.hotels where id=new.hotelid and estado='activo') then raise exception 'Hotel inexistente'; end if;
 if u.rol='cliente' then
   new.channel:='guest'; new.recipientid:=null; -- buzón del hotel
 elsif public.es_personal_del_hotel(new.hotelid) then
   if new.channel='internal' then new.recipientid:=null;
   elsif new.channel<>'guest' or not (roomia_private.linked_guest(new.recipientid,new.hotelid)
     or exists(select from public.messages m where m.hotelid=new.hotelid and m.channel='guest'
       and m.senderrole='cliente' and m.senderid=new.recipientid)) then raise exception 'Destinatario no vinculado'; end if;
 else raise exception 'Hotel no autorizado'; end if;
 return new;
end $$;
drop trigger if exists server_message on public.messages;
create trigger server_message before insert on public.messages for each row execute function roomia_private.message_guard();
create policy chat_read on public.messages for select to authenticated using(channel in ('guest','internal') and
 (public.es_personal_del_hotel(hotelid) or (channel='guest' and public.get_my_role()='cliente'
 and (senderid=auth.uid()::text or recipientid=auth.uid()::text))));
create policy chat_send on public.messages for insert to authenticated with check(senderid=auth.uid()::text);
revoke update,delete on public.messages from authenticated;
grant update(read) on public.messages to authenticated;
create policy chat_seen on public.messages for update to authenticated using(
 senderid<>auth.uid()::text and (recipientid=auth.uid()::text or (recipientid is null and public.es_personal_del_hotel(hotelid))))
 with check(read is true);

revoke insert,update,delete on public.logs from authenticated;
create policy audit_read on public.logs for select to authenticated using(roomia_private.admin(hotelid));
create or replace function roomia_private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare j jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 h text:=coalesce(j->>'hotelid',j->>'hotel_id');
begin
 if tg_table_name='transactions' then
   select hotelid into h from public.reservations where id=j->>'reservationid';
   -- Al borrar en cascada la reserva ya no está. La propia baja queda auditada.
   if h is null and tg_op='DELETE' then return null; end if;
 elsif tg_table_name='hotels' then h:=j->>'id';
 end if;
 insert into public.logs(id,"timestamp","user",role,action,detalles,hotelid,actor_id)
 values(gen_random_uuid()::text,to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),coalesce(auth.uid()::text,'sistema'),
 case when auth.uid() is null then 'sistema' else public.get_my_role() end,
 tg_table_name||':'||tg_op,coalesce(j->>'id',h),h,auth.uid()::text);
 return null;
end $$;
do $$
declare t text;
begin
 foreach t in array array['reservations','transactions','users','hotel_owners','rooms','room_price_variations','hotels','property_details'] loop
 execute format('drop trigger if exists audit_row on public.%I',t);
 execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function roomia_private.audit_change()',t);
 end loop;
end $$;

-- Precios de la estancia. Una edición de estado no cambia una tarifa histórica.
create or replace function roomia_private.quote_booking() returns trigger language plpgsql security definer set search_path='' as $$
declare
 h public.hotels; r public.rooms; item text; svc jsonb; catalog jsonb; parts text[];
 extra numeric:=0; line numeric; base numeric; deposit numeric:=0; add_tax boolean;
 services text[]:='{}'; used text[]:='{}'; n int; arrival date; departure date;
begin
 if tg_op='UPDATE' then
   if (old.id,old.hotelid,old.guestid) is distinct from (new.id,new.hotelid,new.guestid)
     then raise exception 'Reserva no transferible'; end if;
   new.created_at:=old.created_at;
   if current_setting('role',true)='authenticated' and
      not public.es_personal_del_hotel(old.hotelid) then
     new.modificadopor:=old.modificadopor; new.mensajecambio:=old.mensajecambio;
     new.fechacambio:=old.fechacambio; new.cambiadoporid:=old.cambiadoporid;
   end if;
   if current_setting('role',true)='authenticated' and exists(
     select from public.payments where reservation_id=old.id and status='procesando')
     then raise exception 'Cobro en proceso'; end if;
   if (old.roomid,old.fechaentrada,old.fechasalida,old.serviciosadicionales,old.reservation_type)
      is not distinct from (new.roomid,new.fechaentrada,new.fechasalida,new.serviciosadicionales,new.reservation_type) then
     new.noches:=old.noches; new.subtotal:=old.subtotal; new.impuestos:=old.impuestos;
     new.total:=old.total; new.authorized_cents:=old.authorized_cents;
     return new;
   end if;
   if exists(select from public.payments where reservation_id=old.id and status in ('procesando','aprobado'))
     then raise exception 'Orden de pago activa'; end if;
 else
   new.created_at:=clock_timestamp();
   if public.get_my_role()='cliente' then
     if position('[PAYMENT_INFO:' in new.notes)>0 then new.notes:=null; end if; new.modificadopor:=null; new.mensajecambio:=null;
     new.fechacambio:=null; new.cambiadoporid:=null;
   end if;
 end if;
 if new.fechaentrada !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or new.fechasalida !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 then raise exception 'Fecha inválida'; end if;
 arrival:=new.fechaentrada::date; departure:=new.fechasalida::date;
 new.noches:=departure-arrival;
 if new.noches not between 1 and 1096 then raise exception 'Duración inválida'; end if;
 select * into strict h from public.hotels where id=new.hotelid and estado='activo';
 if new.roomid is null then
   select price into strict base from public.property_details where hotel_id=h.id and listing_type='alquiler';
   if departure < (arrival+make_interval(months=>coalesce((h.contacto#>>'{detallesInmueble,minimoMesesAlquiler}')::int,3)))::date
     then raise exception 'Plazo de alquiler insuficiente'; end if;
   deposit:=base; add_tax:=coalesce((h.contacto->>'adicionarIva')::boolean,true);
   new.reservation_type:='alquiler_mensual';
   if cardinality(new.serviciosadicionales)>0 then raise exception 'Alquiler sin extras'; end if;
 else
   select * into strict r from public.rooms where id=new.roomid and hotelid=h.id;
   if r.estado='mantenimiento' then raise exception 'Habitación en mantenimiento'; end if;
   new.reservation_type:='hospedaje'; add_tax:=r.adicionar_iva;
   select sum(coalesce((select v.precio from public.room_price_variations v
     where v.room_id=r.id and v.hotel_id=h.id and
     ((not v.is_weekend and v.fecha=(arrival+i)::text) or (v.is_weekend and extract(isodow from arrival+i) in (5,6)))
     order by v.is_weekend, v.created_at desc, v.id limit 1),r.precio))
     into base from generate_series(0,new.noches-1) i;
 end if;
 catalog:=h.contacto->'serviciosExtra';
 if catalog is null or catalog='[]'::jsonb then
   catalog:='[{"nombre":"Desayuno Premium Orgánico","precio":15},{"nombre":"Pase de Acceso Completo al Spa","precio":25},{"nombre":"Traslado Terrestre Aeropuerto-Hotel","precio":30},{"nombre":"Pase de Oficina WiFi 6E Ultrawide","precio":10}]';
 end if;
 -- Compatibilidad con las etiquetas de la app: solo nombre y personas.
 foreach item in array coalesce(new.serviciosadicionales,'{}') loop
   parts:=regexp_match(item,'^(.+) \(([1-9][0-9]{0,3}) pers( x [0-9]+ días?)? - \$[0-9.]+\)$');
   if parts is null or parts[1]=any(used) then raise exception 'Servicio inválido'; end if;
   select value into strict svc from jsonb_array_elements(catalog) where value->>'nombre'=parts[1] and coalesce(value->>'estado','activo')='activo';
   used:=array_append(used,parts[1]); n:=parts[2]::int;
   line:=round((svc->>'precio')::numeric*n*case when svc->>'tipoCobro'='por_dia' then new.noches else 1 end,2);
   if line is null or line<0 or n>r.capacidad then raise exception 'Extra inválido'; end if;
   extra:=extra+line;
   services:=array_append(services,format('%s (%s pers%s - $%s)',parts[1],n,
     case when svc->>'tipoCobro'='por_dia' then format(' x %s %s',new.noches,case when new.noches=1 then 'día' else 'días' end) else '' end,line));
 end loop;
 new.serviciosadicionales:=services;
 -- Mismas reglas que tax.ts y rental.ts. La garantía no lleva IVA.
 base:=round(base,2);
 new.subtotal:=deposit+extra+case when add_tax then base else round(base/1.15,2) end;
 new.impuestos:=case when add_tax then round((base+extra)*0.15,2) else base-round(base/1.15,2) end;
 new.total:=new.subtotal+new.impuestos;
 new.authorized_cents:=(new.total*100)::bigint;
 return new;
end $$;
drop trigger if exists trg_reservas_quote on public.reservations;
create trigger trg_reservas_quote before insert or update on public.reservations for each row execute function roomia_private.quote_booking();

-- Validar el vínculo de la orden al aplicar el pago, dentro de la misma transacción.
create or replace function roomia_private.payment_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.reservations;
begin
 if new.kind like 'reserva_%' and new.status in ('creado','procesando','aprobado') then
   select * into strict b from public.reservations where id=new.reservation_id for update;
   if new.hotel_id is distinct from b.hotelid or new.payer_id::text is distinct from b.guestid
      or b.authorized_cents is null or new.amount_cents>b.authorized_cents or new.currency<>'USD'
      or b.estado in ('cancelada','finalizada') then raise exception 'Orden no autorizada'; end if;
   if tg_op='INSERT' then new.details:=jsonb_build_object('authorized_cents',b.authorized_cents);
   elsif (old.details->>'authorized_cents')::bigint is distinct from b.authorized_cents
     or (new.amount_cents,new.client_transaction_id,new.kind,new.reservation_id)
        is distinct from (old.amount_cents,old.client_transaction_id,old.kind,old.reservation_id)
     then raise exception 'La orden cambió'; end if;
 end if;
 return new;
end $$;
drop trigger if exists payment_guard on public.payments;
create trigger payment_guard before insert or update on public.payments for each row execute function roomia_private.payment_guard();
create unique index if not exists one_processing_per_booking on public.payments(reservation_id) where status='procesando';

-- Las rutas antiguas rooms/<id> se resuelven por su hotel, nunca por el nombre de archivo.
create or replace function roomia_private.photo_allowed(path text) returns boolean language sql stable security definer set search_path='' as $$
 select path ~ '^(hotels|rooms)/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$' and
 case split_part(path,'/',1)
 when 'hotels' then exists(select from public.hotels where id=split_part(path,'/',2) and public.es_personal_del_hotel(id))
 when 'rooms' then exists(select from public.rooms where id=split_part(path,'/',2) and public.es_personal_del_hotel(hotelid))
 else false end
$$;
drop policy if exists establecimientos_lectura_personal on storage.objects;
drop policy if exists establecimientos_subida_personal on storage.objects;
drop policy if exists establecimientos_edicion_personal on storage.objects;
drop policy if exists establecimientos_borrado_personal on storage.objects;
drop policy if exists photo_scope on storage.objects;
create policy photo_scope on storage.objects for all to authenticated
 using(bucket_id='establecimientos' and roomia_private.photo_allowed(name))
 with check(bucket_id='establecimientos' and roomia_private.photo_allowed(name));

-- Cupo compartido entre instancias. Los clientes nunca eligen el correo.
create table if not exists roomia_private.mail_limits (
 actor text primary key, started timestamptz not null, hits integer not null);
create or replace function public.roomia_mail_request(flow text, target text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u public.users; b public.reservations; a text:=auth.uid()::text; hits_count int;
begin
 if a is null or public.get_my_role()='anon' then return null; end if;
 if flow='booking' then
   select * into b from public.reservations where id=target and
    (guestid=a or public.es_personal_del_hotel(hotelid));
   if not found then return null; end if;
   select * into u from public.users where id=b.guestid;
 elsif flow in ('welcome','password') then
   select * into u from public.users where id=target and
    (id=a or public.get_my_role()='super_admin' or
     (flow='welcome' and id like 'usr-%' and public.es_personal_del_hotel(hotelid)));
 else return null; end if;
 if u.email is null then return null; end if;
 insert into roomia_private.mail_limits as m values(a,now(),1)
 on conflict(actor) do update set
 hits=case when m.started<now()-interval '15 minutes' then 1 else m.hits+1 end,
 started=case when m.started<now()-interval '15 minutes' then now() else m.started end
 returning hits into hits_count;
 if hits_count>10 then return '{"limited":true}'::jsonb; end if;
 return jsonb_build_object('to',u.email,'state',b.estado,'arrival',b.fechaentrada,'departure',b.fechasalida,'total',b.total);
end $$;
revoke all on function public.roomia_mail_request(text,text) from public,anon;
grant execute on function public.roomia_mail_request(text,text) to authenticated;

create table if not exists roomia_private.notices(
 booking text, address text, lease uuid, retry_after timestamptz, sent_at timestamptz,
 attempts int not null default 1, primary key(booking,address));
create or replace function public.roomia_claim_notice(booking_id text, destination text)
returns uuid language sql security definer set search_path='' as $$
 insert into roomia_private.notices as n(booking,address,lease,retry_after)
 values(booking_id,lower(destination),gen_random_uuid(),now()+interval '5 minutes')
 on conflict(booking,address) do update set lease=excluded.lease,retry_after=excluded.retry_after,attempts=n.attempts+1
 where n.sent_at is null and n.retry_after<=now() and n.attempts<6
 returning lease
$$;
create or replace function public.roomia_finish_notice(ticket uuid, delivered boolean)
returns boolean language sql security definer set search_path='' as $$
 update roomia_private.notices set lease=null,sent_at=case when delivered then now() end,
 retry_after=now()+interval '1 minute' where lease=ticket and sent_at is null returning true
$$;
revoke all on function public.roomia_claim_notice(text,text),public.roomia_finish_notice(uuid,boolean) from public,anon,authenticated;
grant execute on function public.roomia_claim_notice(text,text),public.roomia_finish_notice(uuid,boolean) to service_role;
revoke all on all functions in schema roomia_private from public,anon,authenticated;
grant execute on function roomia_private.admin(text),roomia_private.linked_guest(text,text),
 roomia_private.profile_visible(text),roomia_private.photo_allowed(text) to authenticated;
revoke all on all tables in schema roomia_private from public,anon,authenticated;

create or replace function public.hotels_separar_propietario()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  p jsonb;
  v_nombre text;
  v_tel text;
  v_email text;
  v_doc text;
begin
  if tg_op='UPDATE' and old.id<>new.id then raise exception 'ID inmutable'; end if;
  p := new.contacto -> 'propietario';
  if p is null or jsonb_typeof(p) <> 'object' then
    return new;
  end if;

  v_nombre := nullif(btrim(p ->> 'nombre'), '');
  v_tel := nullif(btrim(p ->> 'telefono'), '');
  v_email := nullif(btrim(p ->> 'email'), '');
  v_doc := nullif(btrim(p ->> 'documento'), '');

  if coalesce(v_nombre, v_tel, v_email, v_doc) is not null then
    insert into public.hotel_owners (hotel_id, nombre, telefono, email, documento)
    values (new.id, v_nombre, v_tel, v_email, v_doc)
    on conflict (hotel_id) do update set
      nombre = coalesce(excluded.nombre, public.hotel_owners.nombre),
      telefono = coalesce(excluded.telefono, public.hotel_owners.telefono),
      email = coalesce(excluded.email, public.hotel_owners.email),
      documento = coalesce(excluded.documento, public.hotel_owners.documento),
      updated_at = now();
  end if;

  new.contacto := jsonb_set(
    new.contacto,
    '{propietario}',
    jsonb_build_object('nombre', coalesce(p ->> 'nombre', ''))
  );
  return new;
end;
$function$;

create or replace function public.property_details_sin_datos_privados() returns trigger language plpgsql set search_path='' as $$
begin
 new.owner_email:=null; new.owner_document:=null; new.owner_phone:=null;
 return new;
end $$;
update public.hotels set contacto=contacto where contacto->'propietario' ?| array['telefono','email','documento'];
insert into public.hotel_owners(hotel_id,telefono)
 select hotel_id,owner_phone from public.property_details where hotel_id is not null and nullif(owner_phone,'') is not null
 on conflict(hotel_id) do update set telefono=coalesce(public.hotel_owners.telefono,excluded.telefono);
update public.property_details set owner_phone=null where owner_phone is not null;

create or replace function public.aplicar_pago_reserva(
  p_payment_id uuid, p_payphone_id text, p_card_brand text, p_last_digits text, p_authorization_code text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  pay public.payments%rowtype;
  res public.reservations%rowtype;
  info jsonb;
  pagado numeric;
  pendiente numeric;
  limpio text;
  ahora text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  select * into pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'pago no encontrado';
  end if;
  if pay.status = 'aprobado' then
    return jsonb_build_object('yaAplicado', true, 'reservationId', pay.reservation_id);
  end if;

  select * into res from public.reservations where id = pay.reservation_id for update;
  if not found then
    raise exception 'reserva no encontrada';
  end if;

  if pay.status <> 'procesando' or pay.hotel_id is distinct from res.hotelid
     or pay.payer_id::text is distinct from res.guestid or res.authorized_cents is null
     or res.estado not in ('pendiente','confirmada','ocupada') then
    raise exception 'Orden no aplicable';
  end if;

  begin
    info := (regexp_match(coalesce(res.notes, ''), '\[PAYMENT_INFO:(.*?)\]'))[1]::jsonb;
  exception when others then
    info := null;
  end;
  pagado := coalesce((info ->> 'montoPagado')::numeric, 0);
  if (pay.kind in ('reserva_abono','reserva_total') and (pagado<>0 or res.estado<>'pendiente'))
     or (pay.kind='reserva_saldo' and pagado<=0)
     or pagado < 0 or pay.amount_cents <> (case pay.kind
     when 'reserva_total' then res.authorized_cents
     when 'reserva_abono' then round(res.authorized_cents * 0.20)
     when 'reserva_saldo' then res.authorized_cents - round(pagado*100)
     else -1 end) or pagado*100+pay.amount_cents>res.authorized_cents then
    raise exception 'El importe no coincide con la orden';
  end if;
  pagado := least(res.total, round(pagado + pay.amount_cents / 100.0, 2));
  pendiente := round(res.total - pagado, 2);
  limpio := btrim(regexp_replace(coalesce(res.notes, ''), '\s*\[PAYMENT_INFO:.*?\]', '', 'g'));

  update public.reservations set
    estado = case when estado = 'pendiente' then 'confirmada' else estado end,
    notes = limpio || case when limpio = '' then '' else ' ' end
            || '[PAYMENT_INFO:' || jsonb_build_object('montoPagado', pagado, 'montoPendiente', pendiente)::text || ']',
    modificadopor = 'Payphone',
    mensajecambio = 'Pago en línea recibido: $' || to_char(pay.amount_cents / 100.0, 'FM999999990.00'),
    fechacambio = ahora
  where id = res.id;

  insert into public.transactions (id, reservationid, amount, currency, paymentmethod, status, reference, fecha)
  values (
    'TX-' || pay.client_transaction_id,
    res.id,
    pay.amount_cents / 100.0,
    pay.currency,
    'Payphone' || coalesce(' · ' || nullif(p_card_brand, ''), '') || coalesce(' ****' || nullif(p_last_digits, ''), ''),
    'completado',
    'Payphone ' || coalesce(nullif(p_payphone_id, ''), pay.client_transaction_id)
      || coalesce(' · Aut. ' || nullif(p_authorization_code, ''), ''),
    ahora
  );

  insert into public.logs (hotelid, id, timestamp, "user", role, action, detalles)
  values (
    res.hotelid, 'log-pago-' || pay.id,
    ahora,
    'Payphone',
    'sistema',
    'Pago en línea aprobado',
    'Reserva ' || res.id || ': $' || to_char(pay.amount_cents / 100.0, 'FM999999990.00')
      || ' (' || pay.kind || '). Pagado $' || pagado || ', pendiente $' || pendiente || '.'
  )
  on conflict (id) do nothing;

  update public.payments set
    status = 'aprobado',
    status_detail = null,
    payphone_transaction_id = p_payphone_id,
    card_brand = nullif(p_card_brand, ''),
    last_digits = nullif(p_last_digits, ''),
    authorization_code = nullif(p_authorization_code, ''),
    confirmed_at = now()
  where id = pay.id;

  return jsonb_build_object('yaAplicado', false, 'reservationId', res.id, 'montoPagado', pagado, 'montoPendiente', pendiente);
end;
$function$;
