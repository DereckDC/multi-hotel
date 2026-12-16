-- Ejecutar en PMS. Solo se envía un identificador efímero por cambio.
begin;
create extension if not exists pg_net;
alter table roomia_private.club_changes enable row level security;
create or replace function roomia_private.club_dispatch() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform net.http_post(url:='https://club.roomiapms.site/api/stay',
    headers:='{"Content-Type":"application/json"}'::jsonb,
    body:=jsonb_build_object('revision',new.revision),timeout_milliseconds:=15000);
  return new;
exception when others then
  raise warning 'Club pendiente de reintento';
  return new;
end $$;
revoke all on function roomia_private.club_dispatch() from public,anon,authenticated;
drop trigger if exists club_dispatch on roomia_private.club_changes;
create trigger club_dispatch after insert or update of revision on roomia_private.club_changes
for each row execute function roomia_private.club_dispatch();
create unique index if not exists club_revision_key on roomia_private.club_changes(revision);
-- Una revisión aleatoria solo permite leer la proyección del evento actual.
create or replace function public.club_event(v uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id', c.reservation_id, 'hotelid', r.hotelid, 'guestid', r.guestid,
   'total',r.total,'estado',r.estado,'checkedinat',r.checkedinat,'checkedoutat',r.checkedoutat,
   'fechasalida',r.fechasalida,'paid',coalesce((select sum(t.amount) from public.transactions t
   where t.reservationid=r.id and t.status='completado'),0))
 from roomia_private.club_changes c left join public.reservations r on r.id=c.reservation_id
 where c.revision=v and encode(sha256(convert_to(coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-roomia-event',''),'UTF8')),'hex')='ee98c9e38e15fffef28f8121335ef8a7da7eb0084bffa20e7dc7508f04d27187'
$$;
create or replace function public.club_delivered(v uuid) returns void
language sql security definer set search_path='' as $$
 delete from roomia_private.club_changes where revision=v and encode(sha256(convert_to(coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-roomia-event',''),'UTF8')),'hex')='ee98c9e38e15fffef28f8121335ef8a7da7eb0084bffa20e7dc7508f04d27187'
$$;
revoke all on function public.club_event(uuid), public.club_delivered(uuid) from public,anon,authenticated;
grant execute on function public.club_event(uuid), public.club_delivered(uuid) to anon;
-- Reintento manual seguro de hasta 50 eventos, sin imprimir tokens.
create or replace function roomia_private.club_retry() returns void
language sql security invoker set search_path='' as $$
 update roomia_private.club_changes set revision=gen_random_uuid(),changed_at=clock_timestamp()
 where reservation_id in (select reservation_id from roomia_private.club_changes
 where changed_at<now()-interval '5 minutes' order by changed_at limit 50)
$$;
revoke all on function roomia_private.club_retry() from public,anon,authenticated;
-- Si Cron ya está habilitado, reutilizar un único trabajo de reintentos.
do $job$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('roomia-club-retry','*/10 * * * *','select roomia_private.club_retry()');
 end if;
end $job$;
commit;