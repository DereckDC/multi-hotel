begin;
alter table public.hotels alter column coordenadas drop default;
alter table public.hotels add column if not exists guide_link_hash text;
create unique index if not exists hotels_guide_link_hash on public.hotels(guide_link_hash) where guide_link_hash is not null;
commit;
