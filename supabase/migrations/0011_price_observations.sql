-- Opt-in, anonymised transaction price data. Review carefully: NOT yet executed against a live database by the author.
-- Privacy design: no user_id / project_id / free text is stored. Only coarse facts (category, region, finish, area band, month, rounded amount).
-- A salted hash of the contributor lets us require MANY DISTINCT contributors before any statistic is shown, and lets a user erase their data.
-- Raw rows are unreadable by clients (RLS on, no policies); clients can only call the RPCs below.

create table if not exists public.observation_salt (salt text primary key);
insert into public.observation_salt (salt) select gen_random_uuid()::text where not exists (select 1 from public.observation_salt);
alter table public.observation_salt enable row level security;
revoke all on public.observation_salt from anon, authenticated;

create table if not exists public.price_observations (
  id uuid primary key default gen_random_uuid(),
  category text not null,                 -- BOQ key (e.g. floor_tiling)
  region text not null,                   -- coarse region, never a city or address
  finish text,
  sqm_band text,
  observed_month date not null,           -- first day of the month only
  amount_agorot bigint not null check (amount_agorot between 10000 and 500000000),  -- excl. VAT, rounded to 10 ILS client-side
  contributor_hash text not null,
  ref_hash text not null,                 -- hash of (invoice id, category) → one contribution per invoice line category
  created_at timestamptz not null default now(),
  unique (ref_hash, category)
);
alter table public.price_observations enable row level security;
revoke all on public.price_observations from anon, authenticated;
create index if not exists price_observations_group on public.price_observations (category, region, finish);

-- Consent: append-only log in user_consents (kind = 'aggregate_pricing'); the latest row wins. Withdrawing also erases past contributions.
create or replace function public.set_pricing_consent(p_granted boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); h text;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into public.user_consents (user_id, kind, granted) values (uid, 'aggregate_pricing', p_granted);
  if not p_granted then
    select md5(uid::text || salt) into h from public.observation_salt limit 1;
    delete from public.price_observations where contributor_hash = h;
  end if;
end $$;

create or replace function public.contribute_price_observations(p_invoice_id uuid, p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); consent boolean; s text; n integer;
begin
  if uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select granted into consent from public.user_consents where user_id = uid and kind = 'aggregate_pricing' order by created_at desc limit 1;
  if consent is not true then return 0; end if;
  if p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array' or pg_catalog.jsonb_array_length(p_rows) > 50 then
    raise exception 'invalid rows' using errcode = '22023';
  end if;
  select salt into s from public.observation_salt limit 1;
  insert into public.price_observations (category, region, finish, sqm_band, observed_month, amount_agorot, contributor_hash, ref_hash)
  select r.category, r.region, r.finish, r.sqm_band, pg_catalog.date_trunc('month', r.observed_month)::date, r.amount_agorot,
         md5(uid::text || s), md5(p_invoice_id::text || s || r.category)
  from pg_catalog.jsonb_to_recordset(p_rows) as r(category text, region text, finish text, sqm_band text, observed_month date, amount_agorot bigint)
  where r.category ~ '^[a-z_]{2,40}$' and r.region is not null and pg_catalog.length(r.region) <= 40
    and r.amount_agorot between 10000 and 500000000
  on conflict (ref_hash, category) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Aggregates only: a group is shown only when at least 5 DISTINCT contributors are in it.
create or replace function public.price_stats(p_category text default null) returns table (
  category text, region text, finish text, observations bigint, contributors bigint, p25_agorot bigint, median_agorot bigint, p75_agorot bigint)
language sql security definer set search_path = '' stable as $$
  select o.category, o.region, o.finish, count(*), count(distinct o.contributor_hash),
         round(percentile_cont(0.25) within group (order by o.amount_agorot))::bigint,
         round(percentile_cont(0.5)  within group (order by o.amount_agorot))::bigint,
         round(percentile_cont(0.75) within group (order by o.amount_agorot))::bigint
  from public.price_observations o
  where auth.uid() is not null and (p_category is null or o.category = p_category)
  group by o.category, o.region, o.finish
  having count(distinct o.contributor_hash) >= 5
  order by o.category, o.region $$;

revoke all on function public.set_pricing_consent(boolean), public.contribute_price_observations(uuid, jsonb), public.price_stats(text) from public, anon;
grant execute on function public.set_pricing_consent(boolean), public.contribute_price_observations(uuid, jsonb), public.price_stats(text) to authenticated;
