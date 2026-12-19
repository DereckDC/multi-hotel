-- Inmuebles. Una solicitud no ocupa fechas. Solo el propietario crea la reserva.
create table roomia_private.rental_requests (
 id text primary key default ('ARR-'||gen_random_uuid()::text),
 hotel text not null references public.hotels(id) on delete restrict,
 applicant text not null references public.users(id) on delete restrict,
 starts date not null, ends date not null, months int not null check(months between 1 and 36),
 terms jsonb not null, note text not null default '',
 status text not null default 'solicitada' check(status in ('solicitada','aprobada','pagada','rechazada','vencida','cancelada')),
 created timestamptz not null default now(), expires timestamptz, approved_by text, verified_by text, receipt text
);
alter table roomia_private.rental_requests enable row level security;
revoke all on roomia_private.rental_requests from public,anon,authenticated;
create unique index rental_open on roomia_private.rental_requests(hotel,applicant,starts,ends) where status in ('solicitada','aprobada');
create index rental_expiry on roomia_private.rental_requests(expires) where status='aprobada';

create function roomia_private.rental_terms(h public.hotels) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('rent',d.price,'deposit',coalesce((h.contacto#>>'{detallesInmueble,garantiaMeses}')::int,1),
 'iva',coalesce((h.contacto#>>'{detallesInmueble,adicionarIva}')::boolean,(h.contacto->>'adicionarIva')::boolean,true),
 'minimum',coalesce((h.contacto#>>'{detallesInmueble,minimoMesesAlquiler}')::int,3))
 from public.property_details d where d.hotel_id=h.id and h.estado='activo' and d.listing_type='alquiler'
 and h.contacto->>'tipoEstablecimiento' in ('casa','departamento') and h.contacto->>'finalidad'='alquiler'
 and coalesce(h.contacto#>>'{detallesInmueble,modalidad}','mes')='mes'
 and (h.contacto#>>'{detallesInmueble,capacidad}')::int>0 and d.price>0
 and d.price=(h.contacto#>>'{detallesInmueble,precio}')::numeric
 and coalesce((h.contacto#>>'{detallesInmueble,garantiaMeses}')::int,1) between 1 and 3
$$;

create function roomia_private.expire_rentals() returns void language sql security definer set search_path='' as $$
 update public.reservations r set estado='cancelada', mensajecambio='Plazo de pago vencido'
 from roomia_private.rental_requests a where a.id=r.id and a.status='aprobada' and a.expires<=now() and r.estado='pendiente'
 and not exists(select from public.payments p where p.reservation_id=r.id and p.status in ('procesando','aprobado'))
$$;
revoke all on function roomia_private.expire_rentals() from public,anon,authenticated;
select cron.schedule('roomia-rentals-expire','* * * * *','select roomia_private.expire_rentals()');

create function public.rental_action(action text, item text, start_day date default null, duration int default null, detail text default '', expected jsonb default null)
returns text language plpgsql security definer set search_path='' as $$
declare
 uid text:=auth.uid()::text; a roomia_private.rental_requests; h public.hotels; r public.reservations;
 terms_now jsonb; today date:=(now() at time zone 'America/Guayaquil')::date;
begin
 if uid is null or not exists(select from public.users where id=uid and estado='activo') then raise exception 'Cuenta inactiva'; end if;
 if action='request' then
   select * into strict h from public.hotels where id=item for share;
   terms_now:=roomia_private.rental_terms(h);
   if public.get_my_role() is distinct from 'cliente' or h.owner_id is null or terms_now is null or expected is distinct from terms_now
     or start_day is null or start_day<today or duration is null or duration not between greatest(1,(terms_now->>'minimum')::int) and 36
     or not public.hotel_admite_reservas(h.id) then raise exception 'Revisa las condiciones y disponibilidad del inmueble'; end if;
   insert into roomia_private.rental_requests(hotel,applicant,starts,ends,months,terms,note)
    values(item,uid,start_day,(start_day+make_interval(months=>duration))::date,duration,terms_now,left(coalesce(detail,''),500)) returning * into a;
   return a.id;
 end if;
 if action='approve' then perform roomia_private.expire_rentals(); end if;
 if action='paid' then
   select * into strict r from public.reservations where id=item and public.es_personal_del_hotel(hotelid) for update;
 end if;
 select * into strict a from roomia_private.rental_requests where id=item for update;
 select * into strict h from public.hotels where id=a.hotel for share;
 if action='withdraw' and a.applicant=uid and a.status='solicitada' then
   update roomia_private.rental_requests set status='cancelada' where id=item;
 elsif action in ('approve','reject') and h.owner_id=uid and a.status='solicitada' then
   if action='reject' then update roomia_private.rental_requests set status='rechazada' where id=item;return item; end if;
   if a.starts<today or a.terms is distinct from roomia_private.rental_terms(h) then raise exception 'Fechas o condiciones cambiaron. Solicita una nueva petición.'; end if;
   update roomia_private.rental_requests set status='aprobada',expires=clock_timestamp()+interval '24 hours',approved_by=uid where id=item;
   insert into public.reservations(id,hotelid,guestid,fechaentrada,fechasalida,estado,total,serviciosadicionales,reservation_type,qrcode)
   values(item,h.id,a.applicant,a.starts::text,a.ends::text,'pendiente',0,'{}','alquiler_mensual','ROOMIA-'||item);
 elsif action='paid' and r.estado='pendiente' and a.status='aprobada' and a.expires>clock_timestamp() and length(trim(detail)) between 3 and 100 then
   if exists(select from public.payments where reservation_id=item and status in ('creado','procesando','aprobado')) then raise exception 'Hay un pago en línea activo'; end if;
   update roomia_private.rental_requests set verified_by=uid,receipt=trim(detail) where id=item;
   insert into public.transactions(id,reservationid,amount,currency,paymentmethod,status,reference,fecha)
   values('TX-'||item,item,r.total,'USD','Recepción','completado',trim(detail),now()::text);
   update public.reservations set estado='confirmada',recepcionistaid=uid,notes='[PAYMENT_INFO:'||jsonb_build_object('montoPagado',r.total,'montoPendiente',0)::text||']' where id=item;
 else raise exception 'Acción no disponible'; end if;
 return item;
end $$;
revoke all on function public.rental_action from public,anon;
grant execute on function public.rental_action to authenticated;

create function public.my_rentals() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'hotel',a.hotel,'name',h.nombre,'starts',a.starts,'ends',a.ends,
 'months',a.months,'terms',a.terms,'note',a.note,'status',a.status,'expires',a.expires,'owner',h.owner_id=auth.uid()::text,
 'applicant',concat_ws(' ',u.nombre,u.apellido),'total',r.total,'staff',public.es_personal_del_hotel(a.hotel)) order by a.created desc),'[]')
 from roomia_private.rental_requests a join public.hotels h on h.id=a.hotel join public.users u on u.id=a.applicant
 left join public.reservations r on r.id=a.id
 where a.applicant=auth.uid()::text or h.owner_id=auth.uid()::text or (a.status='aprobada' and public.es_personal_del_hotel(a.hotel))
$$;
revoke all on function public.my_rentals from public,anon;
grant execute on function public.my_rentals to authenticated;

alter table public.reservations add column rental_deposit numeric;
CREATE OR REPLACE FUNCTION roomia_private.quote_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 h public.hotels; r public.rooms; item text; svc jsonb; catalog jsonb; parts text[];
 extra numeric:=0; line numeric; base numeric; deposit numeric:=0; add_tax boolean;
 services text[]:='{}'; used text[]:='{}'; n int; arrival date; departure date;
begin
 new.rental_deposit:=null;
 if tg_op='UPDATE' then
   new.rental_deposit:=old.rental_deposit;
   if old.rental_deposit is not null and (old.roomid,old.fechaentrada,old.fechasalida,old.serviciosadicionales,old.reservation_type)
       is distinct from (new.roomid,new.fechaentrada,new.fechasalida,new.serviciosadicionales,new.reservation_type)
    then raise exception 'Solicita un nuevo contrato para cambiar las fechas'; end if;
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
   r.capacidad:=(h.contacto#>>'{detallesInmueble,capacidad}')::int;
   if coalesce(r.capacidad,0)<1 or base is null or base<=0 or base is distinct from (h.contacto#>>'{detallesInmueble,precio}')::numeric
    or coalesce(h.contacto->>'tipoEstablecimiento','') not in ('casa','departamento') or h.contacto->>'finalidad' is distinct from 'alquiler'
   then raise exception 'Ficha del inmueble incompleta'; end if;
   add_tax:=coalesce((h.contacto#>>'{detallesInmueble,adicionarIva}')::boolean,(h.contacto->>'adicionarIva')::boolean,true);
   if h.contacto#>>'{detallesInmueble,modalidad}'='noche' then
    new.reservation_type:='hospedaje'; base:=base*new.noches;
   else
   if tg_op<>'INSERT' or not exists(select from roomia_private.rental_requests a where a.id=new.id and a.hotel=h.id and a.applicant=new.guestid
     and a.status='aprobada' and a.approved_by=auth.uid()::text and a.approved_by=h.owner_id and a.expires>now()
     and a.starts=arrival and a.ends=departure and a.terms=roomia_private.rental_terms(h))
     then raise exception 'Se necesita la aprobación del propietario'; end if;
   if departure < (arrival+make_interval(months=>coalesce((h.contacto#>>'{detallesInmueble,minimoMesesAlquiler}')::int,3)))::date
     then raise exception 'Plazo de alquiler insuficiente'; end if;
   deposit:=base*coalesce((h.contacto#>>'{detallesInmueble,garantiaMeses}')::int,1);
   new.rental_deposit:=deposit;
   new.reservation_type:='alquiler_mensual';
   if cardinality(new.serviciosadicionales)>0 then raise exception 'Alquiler sin extras'; end if;
   end if;
 else
   if h.contacto->>'tipoEstablecimiento' in ('casa','departamento') then raise exception 'Selecciona el inmueble completo'; end if;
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
 if jsonb_typeof(catalog) is distinct from 'array' then catalog:='[]'; end if;
 -- Compatibilidad con las etiquetas de la app: solo nombre y personas.
 foreach item in array coalesce(new.serviciosadicionales,'{}') loop
   parts:=regexp_match(item,'^(.+) \(([1-9][0-9]{0,3}) pers( x [0-9]+ días?)? - \$[0-9.]+\)$');
   if parts is null or parts[1]=any(used) then raise exception 'Servicio inválido'; end if;
   select value into strict svc from jsonb_array_elements(catalog) where value->>'nombre'=parts[1] and (value->>'estado')='activo';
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
end $function$
;
CREATE OR REPLACE FUNCTION roomia_private.payment_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b public.reservations;
begin
 if new.kind like 'reserva_%' and new.status in ('creado','procesando','aprobado') then
   select * into strict b from public.reservations where id=new.reservation_id for update;
   if b.rental_deposit is not null and (new.kind<>'reserva_total' or new.amount_cents<>b.authorized_cents
    or not exists(select from roomia_private.rental_requests a where a.id=b.id and
      ((a.status='aprobada' and a.expires>clock_timestamp()) or (a.status='pagada' and new.status='aprobado' and tg_op='UPDATE'))))
    then raise exception 'El alquiler requiere el pago inicial completo dentro del plazo'; end if;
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
end $function$
;

create function roomia_private.rental_transition() returns trigger language plpgsql security definer set search_path='' as $$
declare a roomia_private.rental_requests;
begin
 if old.rental_deposit is null then return new; end if;
 select * into strict a from roomia_private.rental_requests where id=old.id for update;
 if a.status='aprobada' and new.estado='confirmada' then
   if a.expires<=clock_timestamp() or (a.verified_by is null and not exists(
     select from public.payments where reservation_id=old.id and kind='reserva_total' and status='procesando'
       and amount_cents=old.authorized_cents and coalesce(current_setting('role',true),'')<>'authenticated'))
   then raise exception 'Verifica el pago inicial completo antes de confirmar'; end if;
   update roomia_private.rental_requests set status='pagada' where id=a.id;
   update roomia_private.rental_requests set status='rechazada' where hotel=a.hotel and status='solicitada' and starts<a.ends and ends>a.starts;
 elsif new.estado='cancelada' then
   if a.status='pagada' and auth.uid() is not null and not exists(select from public.hotels where id=a.hotel and owner_id=auth.uid()::text)
   then raise exception 'La cancelación requiere acuerdo con el propietario'; end if;
   update roomia_private.rental_requests set status=case when expires<=now() and status='aprobada' then 'vencida' else 'cancelada' end where id=a.id;
 elsif a.status<>'pagada' or new.estado not in ('ocupada','finalizada','confirmada') then raise exception 'Cambio de estado no permitido';
 end if;
 return new;
end $$;
create trigger rental_transition after update on public.reservations for each row when(old.estado is distinct from new.estado) execute function roomia_private.rental_transition();

create function roomia_private.require_property_data() returns trigger language plpgsql set search_path='' as $$
declare d jsonb:=new.contacto->'detallesInmueble';
begin
 if new.contacto->>'tipoEstablecimiento' in ('casa','departamento') and new.estado='activo' and
 (coalesce((d->>'precio')::numeric,0)<=0 or coalesce((d->>'capacidad')::int,0)<=0 or coalesce(d->>'modalidad','mes') not in ('mes','noche')
 or coalesce((d->>'garantiaMeses')::int,1) not between 1 and 3) then raise exception 'Completa precio, capacidad y condiciones del inmueble'; end if;
 return new;
end $$;
create trigger require_property_data before insert or update of contacto,estado on public.hotels for each row execute function roomia_private.require_property_data();

CREATE OR REPLACE FUNCTION public.roomia_mail_request(flow text, target text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 return jsonb_build_object('to',u.email,'state',b.estado,'arrival',b.fechaentrada,'departure',b.fechasalida,'total',b.total,'monthly',b.reservation_type='alquiler_mensual');
end $function$
;
