-- RenovAI schema (Phase 2 DRAFT). NOT yet executed against a live Supabase project — review and test before use.
-- Money = integer agorot. All sensitive tables have RLS enabled.
create extension if not exists pgcrypto;

create type user_role as enum ('owner','contractor','admin');
create type verification_status as enum ('verified','ai_candidate','unverified');
create type finish_level as enum ('economy','standard','premium');
create type project_status as enum ('draft','planning','quotes','active','done');
create type quote_status as enum ('draft','submitted','selected','rejected','expired');
create type vat_status as enum ('included','excluded','unspecified');
create type change_order_status as enum ('pending','approved','rejected');
create type price_verification as enum ('demo','verified');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'owner',
  full_name text, created_at timestamptz not null default now()
);
create table properties (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade,
  name text not null, address text not null, city text not null, property_type text not null, floor int, total_area_sqm numeric(8,2) check (total_area_sqm > 0),
  rooms_count numeric(4,1), construction_year int, default_ceiling_height_m numeric(4,2), main_photo_path text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table floor_plans (
  id uuid primary key default gen_random_uuid(), property_id uuid not null references properties(id) on delete cascade,
  storage_path text not null, mime_type text not null, width_m numeric(6,2), height_m numeric(6,2), calibrated boolean not null default false, created_at timestamptz not null default now()
);
create table rooms (
  id uuid primary key default gen_random_uuid(), property_id uuid not null references properties(id) on delete cascade,
  name text not null, room_type text not null, polygon jsonb not null, ceiling_height_m numeric(4,2) not null check (ceiling_height_m between 1.8 and 6),
  infrastructure_notes text, verification verification_status not null default 'unverified', created_at timestamptz not null default now()
);
create table room_measurements (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references rooms(id) on delete cascade,
  length_m numeric(6,2), width_m numeric(6,2), area_sqm numeric(8,2) not null check (area_sqm > 0), perimeter_m numeric(8,2), source text not null default 'manual', created_at timestamptz not null default now()
);
create table room_openings (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references rooms(id) on delete cascade,
  kind text not null check (kind in ('door','window')), width_m numeric(4,2) not null check (width_m > 0), height_m numeric(4,2) not null check (height_m > 0)
);
create table room_photos (id uuid primary key default gen_random_uuid(), room_id uuid not null references rooms(id) on delete cascade, storage_path text not null, created_at timestamptz not null default now());
create table renovation_projects (
  id uuid primary key default gen_random_uuid(), property_id uuid not null references properties(id) on delete cascade, owner_id uuid not null references profiles(id),
  name text not null, scope text[] not null, finish finish_level not null, budget_agorot bigint not null check (budget_agorot >= 0), start_date date, end_date date,
  status project_status not null default 'planning', notes text, created_at timestamptz not null default now()
);
create table project_rooms (project_id uuid references renovation_projects(id) on delete cascade, room_id uuid references rooms(id) on delete restrict, primary key (project_id, room_id));
create table project_measurement_snapshots (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, room_id uuid not null,
  snapshot jsonb not null, taken_at timestamptz not null default now()  -- immutable: no UPDATE policy
);
create table project_photos (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, kind text not null check (kind in ('current','inspiration')), storage_path text not null, label text, sort_order int default 0);
create table work_categories (key text primary key, label_he text not null);
create table bills_of_quantities (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, confirmed boolean not null default false, created_at timestamptz not null default now());
create table boq_items (
  id uuid primary key default gen_random_uuid(), boq_id uuid not null references bills_of_quantities(id) on delete cascade, key text not null, category text not null, description text not null, unit text not null,
  quantity numeric(12,3) not null check (quantity >= 0), waste_pct numeric(4,3) default 0, labor_min_agorot bigint, labor_max_agorot bigint, material_min_agorot bigint, material_max_agorot bigint,
  quantity_source text not null, confidence text not null, verification text not null, notes text, sort_order int default 0
);
create table contractors (
  id uuid primary key references profiles(id) on delete cascade, business_name text not null, description text, experience_years int, service_areas text[], verified boolean not null default false, verified_at timestamptz
);
create table contractor_specialties (contractor_id uuid references contractors(id) on delete cascade, category text not null, primary key (contractor_id, category));
create table quote_requests (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, area text not null, share_floor_plan boolean not null default false, status text not null default 'open', created_at timestamptz not null default now());
create table quote_request_shares (  -- explicit, per-contractor consent record
  id uuid primary key default gen_random_uuid(), quote_request_id uuid not null references quote_requests(id) on delete cascade, contractor_id uuid not null references contractors(id) on delete cascade,
  approved_photo_ids uuid[] default '{}', created_at timestamptz not null default now(), unique (quote_request_id, contractor_id)
);
create table quotes (
  id uuid primary key default gen_random_uuid(), quote_request_id uuid references quote_requests(id) on delete cascade, project_id uuid not null references renovation_projects(id) on delete cascade, contractor_id uuid references contractors(id),
  external_contractor_name text, status quote_status not null default 'draft', vat vat_status not null default 'unspecified', warranty_months int, duration_days int, payment_terms text, exclusions text[], valid_until date, notes text,
  source_document_path text, created_at timestamptz not null default now()
);
create table quote_items (id uuid primary key default gen_random_uuid(), quote_id uuid not null references quotes(id) on delete cascade, boq_key text, description text not null, total_agorot bigint not null check (total_agorot >= 0), materials_agorot bigint, labor_agorot bigint, spec text, unclear boolean default false);
create table market_prices (
  id uuid primary key default gen_random_uuid(), category text not null, item text not null, region text not null, unit text not null, finish finish_level not null,
  min_agorot bigint not null, avg_agorot bigint, max_agorot bigint not null, sample_size int, source text, updated_on date, verification price_verification not null default 'demo'
);
create table ai_analyses (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id), project_id uuid references renovation_projects(id) on delete cascade, kind text not null, model text, status text not null, result jsonb, created_at timestamptz not null default now());
create table budget_forecasts (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, quote_id uuid references quotes(id), assumptions jsonb not null, created_at timestamptz not null default now());
create table invoices (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, storage_path text, vat_included boolean not null default true, confirmed boolean not null default false, created_at timestamptz not null default now());
create table invoice_items (id uuid primary key default gen_random_uuid(), invoice_id uuid not null references invoices(id) on delete cascade, description text not null, boq_key text, amount_agorot bigint not null);
create table payments (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, label text, amount_agorot bigint not null check (amount_agorot > 0), paid_on date not null);
create table change_orders (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, title text not null, amount_agorot bigint not null, status change_order_status not null default 'pending', created_at timestamptz not null default now());
create table milestones (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, title text not null, due_date date, done boolean not null default false);
create table messages (id uuid primary key default gen_random_uuid(), project_id uuid not null references renovation_projects(id) on delete cascade, sender_id uuid not null references profiles(id), body text not null, created_at timestamptz not null default now());
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, kind text not null, payload jsonb, read boolean not null default false, created_at timestamptz not null default now());
create table reviews (  -- only for completed platform projects
  id uuid primary key default gen_random_uuid(), project_id uuid not null unique references renovation_projects(id), contractor_id uuid not null references contractors(id), rating int not null check (rating between 1 and 5), body text, created_at timestamptz not null default now()
);
create table subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, plan text not null, status text not null, created_at timestamptz not null default now());
create table user_consents (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, kind text not null, granted boolean not null, created_at timestamptz not null default now());

create index on properties(owner_id); create index on rooms(property_id); create index on renovation_projects(property_id);
create index on boq_items(boq_id); create index on quotes(project_id); create index on quote_items(quote_id); create index on payments(project_id);

-- Helper: ownership checks
create function is_property_owner(pid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from properties where id = pid and owner_id = auth.uid()) $$;
create function is_project_owner(pid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from renovation_projects where id = pid and owner_id = auth.uid()) $$;

-- RLS
do $$ declare t text; begin
  for t in select unnest(array['profiles','properties','floor_plans','rooms','room_measurements','room_openings','room_photos','renovation_projects','project_rooms','project_measurement_snapshots','project_photos','bills_of_quantities','boq_items','contractors','contractor_specialties','quote_requests','quote_request_shares','quotes','quote_items','ai_analyses','budget_forecasts','invoices','invoice_items','payments','change_orders','milestones','messages','notifications','reviews','subscriptions','user_consents','market_prices','work_categories']) loop
    execute format('alter table %I enable row level security', t);
  end loop; end $$;

-- profiles: read/update own; role changes only via service role (column privilege revoked below)
create policy profiles_self on profiles for select using (id = auth.uid());
create policy profiles_update_self on profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke update (role) on profiles from authenticated;

create policy properties_owner on properties for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy floor_plans_owner on floor_plans for all using (is_property_owner(property_id)) with check (is_property_owner(property_id));
create policy rooms_owner on rooms for all using (is_property_owner(property_id)) with check (is_property_owner(property_id));
create policy room_meas_owner on room_measurements for all using (exists (select 1 from rooms r where r.id = room_id and is_property_owner(r.property_id)));
create policy room_open_owner on room_openings for all using (exists (select 1 from rooms r where r.id = room_id and is_property_owner(r.property_id)));
create policy room_photos_owner on room_photos for all using (exists (select 1 from rooms r where r.id = room_id and is_property_owner(r.property_id)));
create policy projects_owner on renovation_projects for all using (owner_id = auth.uid()) with check (owner_id = auth.uid() and is_property_owner(property_id));
create policy project_rooms_owner on project_rooms for all using (is_project_owner(project_id));
create policy snapshots_select on project_measurement_snapshots for select using (is_project_owner(project_id));
create policy snapshots_insert on project_measurement_snapshots for insert with check (is_project_owner(project_id));  -- no update/delete policy: immutable
create policy project_photos_owner on project_photos for all using (is_project_owner(project_id));
create policy boq_owner on bills_of_quantities for all using (is_project_owner(project_id));
create policy boq_items_owner on boq_items for all using (exists (select 1 from bills_of_quantities b where b.id = boq_id and is_project_owner(b.project_id)));
create policy quotes_owner on quotes for all using (is_project_owner(project_id));
create policy quote_items_owner on quote_items for all using (exists (select 1 from quotes q where q.id = quote_id and is_project_owner(q.project_id)));
create policy invoices_owner on invoices for all using (is_project_owner(project_id));
create policy invoice_items_owner on invoice_items for all using (exists (select 1 from invoices i where i.id = invoice_id and is_project_owner(i.project_id)));
create policy payments_owner on payments for all using (is_project_owner(project_id));
create policy change_orders_owner on change_orders for all using (is_project_owner(project_id));
create policy milestones_owner on milestones for all using (is_project_owner(project_id));
create policy forecasts_owner on budget_forecasts for all using (is_project_owner(project_id));
create policy ai_owner on ai_analyses for select using (owner_id = auth.uid());
create policy quote_requests_owner on quote_requests for all using (is_project_owner(project_id));
create policy qr_shares_owner on quote_request_shares for all using (exists (select 1 from quote_requests r where r.id = quote_request_id and is_project_owner(r.project_id)));
-- Contractors see ONLY requests explicitly shared with them (never properties/floor plans/rooms directly)
create policy qr_contractor_read on quote_requests for select using (exists (select 1 from quote_request_shares s where s.quote_request_id = id and s.contractor_id = auth.uid()));
create policy contractors_self on contractors for all using (id = auth.uid()) with check (id = auth.uid() and verified = false);
create policy contractors_public_read on contractors for select using (true);
create policy specialties_self on contractor_specialties for all using (contractor_id = auth.uid());
create policy messages_party on messages for all using (sender_id = auth.uid() or is_project_owner(project_id));
create policy notifications_self on notifications for all using (user_id = auth.uid());
create policy subscriptions_self on subscriptions for select using (user_id = auth.uid());
create policy consents_self on user_consents for all using (user_id = auth.uid());
create policy reviews_read on reviews for select using (true);
create policy market_prices_read on market_prices for select using (true);
create policy work_categories_read on work_categories for select using (true);
-- TODO(Phase 2): contractor quote policies for shared requests, reviews insert tied to completed projects, admin role policies via service role, storage bucket policies (private buckets + signed URLs), seed script.
