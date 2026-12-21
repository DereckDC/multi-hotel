-- Set founder_rate only for explicitly protected accounts.
alter table public.subscriptions add column founder_rate boolean not null default false;
create function public.protect_founder_rate() returns trigger language plpgsql set search_path='' as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_op='INSERT' then new.founder_rate := false;
    else new.founder_rate := old.founder_rate; end if;
  end if;
  return new;
end $$;
create trigger protect_founder_rate before insert or update on public.subscriptions
for each row execute function public.protect_founder_rate();
