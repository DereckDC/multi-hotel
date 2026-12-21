-- Órdenes de prueba de Club y ERP. No contienen identidad ni credenciales.
create table public.roomia_checkout_test(
 ref text primary key check (ref ~ '^(club|erp)-[a-f0-9]{32}$'),
 amount integer not null check(amount>0), plan text not null, created timestamptz not null,
 card_url text, app_url text, tx text unique, confirmed timestamptz, busy_until timestamptz
);
alter table public.roomia_checkout_test enable row level security;
revoke all on public.roomia_checkout_test from public,anon,authenticated;
grant select,insert,update,delete on public.roomia_checkout_test to service_role;
