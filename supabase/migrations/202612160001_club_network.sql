-- Roomia Club: internal event outbox. Money and stay state are read from PMS
-- by the trusted connector. No SRI tables, secrets or guest details in payloads.
begin;
create schema if not exists roomia_private;
create table if not exists roomia_private.club_changes (
 reservation_id text primary key,
 revision uuid not null default gen_random_uuid(),
 changed_at timestamptz not null default clock_timestamp()
);
revoke all on roomia_private.club_changes from public,anon,authenticated;
create or replace function roomia_private.club_changed() returns trigger
language plpgsql security definer set search_path='' as $$
declare previous_id text; current_id text;
begin
 if tg_table_name='transactions' then
   if tg_op<>'INSERT' then previous_id:=old.reservationid; end if;
   if tg_op<>'DELETE' then current_id:=new.reservationid; end if;
 else
   if tg_op<>'INSERT' then previous_id:=old.id; end if;
   if tg_op<>'DELETE' then current_id:=new.id; end if;
 end if;
 insert into roomia_private.club_changes(reservation_id)
 select distinct r from unnest(array[previous_id,current_id]) as q(r) where r is not null order by r
 on conflict(reservation_id) do update set revision=gen_random_uuid(),changed_at=clock_timestamp();
 return null;
end;
$$;
revoke all on function roomia_private.club_changed() from public,anon,authenticated;
drop trigger if exists club_reservation_changes on public.reservations;
create trigger club_reservation_changes after insert or update or delete on public.reservations
for each row execute function roomia_private.club_changed();
drop trigger if exists club_payment_changes on public.transactions;
create trigger club_payment_changes after insert or update or delete on public.transactions
for each row execute function roomia_private.club_changed();
create or replace function public.club_pending() returns table(reservation_id text,revision uuid)
language sql security definer set search_path='' as $$
 select c.reservation_id,c.revision from roomia_private.club_changes c order by c.changed_at limit 100
$$;
create or replace function public.club_ack(r text,v uuid) returns void
language sql security definer set search_path='' as $$
 delete from roomia_private.club_changes where reservation_id=r and revision=v
$$;
revoke all on function public.club_pending(),public.club_ack(text,uuid) from public,anon,authenticated;
grant execute on function public.club_pending(),public.club_ack(text,uuid) to service_role;
commit;
