-- Real price list + professionals directory (reference data, read-only for app users).
-- Seeded by 0008/0009_* (generated from RenovAI-National.xlsx). Not yet executed against a live database by the author.

create table if not exists public.price_list_items (
  id text primary key,                                   -- e.g. W0001
  category text not null,
  name text not null,
  unit text not null,
  min_agorot bigint check (min_agorot >= 0),
  max_agorot bigint check (max_agorot >= 0),
  mid_agorot bigint check (mid_agorot >= 0),
  vat text not null default 'unknown' check (vat in ('included','excluded','mixed','unknown')),
  notes text,
  source_url text,
  reviewed_on date,
  status text not null check (status in ('estimate','public_list','missing')),  -- never 'verified': none of this data is independently verified
  status_note text,
  check (status = 'missing' or (min_agorot is not null and max_agorot is not null and min_agorot <= max_agorot))
);
create index if not exists price_list_items_category_idx on public.price_list_items (category);

create table if not exists public.professionals (
  id text primary key,                                   -- B#### (business listings) / REG-#### (contractor registry)
  name text not null,
  trade text not null,
  work_types text,
  phone text,
  service_area text,
  source_url text,
  listed_on date,
  origin text not null check (origin in ('listed','registry')),   -- registry = name only; phone and work NOT verified
  registry_codes text,
  registry_city text
);
create index if not exists professionals_trade_idx on public.professionals (trade);
create index if not exists professionals_origin_idx on public.professionals (origin);

alter table public.price_list_items enable row level security;
alter table public.professionals enable row level security;
drop policy if exists price_list_items_read on public.price_list_items;
create policy price_list_items_read on public.price_list_items for select to authenticated using (true);
drop policy if exists professionals_read on public.professionals;
create policy professionals_read on public.professionals for select to authenticated using (true);

-- Reference data: clients may read only; seeding/updating is done by migrations or the service role.
revoke insert, update, delete on public.price_list_items, public.professionals from authenticated, anon;
grant select on public.price_list_items, public.professionals to authenticated;

create or replace function public.professional_trades() returns table (trade text) language sql stable security invoker set search_path = public as
$$ select distinct p.trade from public.professionals p order by 1 $$;
grant execute on function public.professional_trades() to authenticated;
