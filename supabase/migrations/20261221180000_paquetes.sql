create table public.pms_paquetes(ref text primary key,owner_id text not null references public.users(id),hasta timestamptz not null);
alter table public.pms_paquetes enable row level security;
revoke all on public.pms_paquetes from public,anon,authenticated;
create function public.pms_paquete(p_uid text,p_ref text,p_fin timestamptz,p_anual boolean)
returns boolean language plpgsql security definer set search_path=public as $$
declare s subscriptions;
begin
 select * into strict s from subscriptions where owner_id=p_uid for update;
 if s.plan_id<>'roomia-1' or s.status in ('cancelada','suspendida') or p_fin<=now()
 or not exists(select from users where id=p_uid and rol='hotel_admin')
 then raise exception 'Requiere cuenta Roomia 1'; end if;
 insert into pms_paquetes values(p_ref,p_uid,p_fin) on conflict do nothing;
 if not found then return exists(select from pms_paquetes where ref=p_ref and owner_id=p_uid); end if;
 update subscriptions set status='activa',current_period_end=greatest(current_period_end,p_fin),billing=case when p_anual then 'anual' else 'mensual' end,updated_at=now() where owner_id=p_uid;
 return true;
end $$;
revoke all on function public.pms_paquete(text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.pms_paquete(text,text,timestamptz,boolean) to service_role;
