-- Project lifecycle, contractor side, email-notification bookkeeping and message images.
-- Validate before relying on it: it was checked against a local PostgreSQL with Supabase-style stubs, NOT against your live project.

alter table public.renovation_projects add column if not exists completed_at timestamptz;

-- ───── 1) email notifications: per-user opt-out + delivery bookkeeping ─────
alter table public.profiles add column if not exists email_notifications boolean not null default true;
grant update (email_notifications) on public.profiles to authenticated;
alter table public.notifications add column if not exists emailed_at timestamptz;
create index if not exists notifications_unsent on public.notifications (created_at) where emailed_at is null;
-- Users may only mark their own notifications read; delivery bookkeeping belongs to the server.
revoke update on public.notifications from authenticated;
grant update (read) on public.notifications to authenticated;

-- ───── 2) a contractor can never grant themselves "selected" (accepted) status ─────
create or replace function public.guard_quote_status() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and auth.uid() = new.contractor_id then
    if new.status not in ('draft', 'submitted') then raise exception 'contractors cannot set this quote status' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and old.status in ('selected', 'rejected', 'expired') then raise exception 'this quote is locked' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_quote_status on public.quotes;
create trigger trg_guard_quote_status before insert or update on public.quotes for each row execute function public.guard_quote_status();

-- ───── 3) owner selects a marketplace quote → it becomes 'selected' and the contractor is notified (once) ─────
create or replace function public.sync_selected_quote() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- a different quote was chosen: the previous marketplace selection is withdrawn
  update quotes set status = 'submitted' where project_id = new.project_id and contractor_id is not null and status = 'selected' and id is distinct from new.quote_id;
  if new.quote_id is not null then
    with upd as (
      update quotes set status = 'selected' where id = new.quote_id and project_id = new.project_id and contractor_id is not null and status = 'submitted'
      returning contractor_id, project_id, id)
    insert into notifications (user_id, kind, payload)
      select contractor_id, 'quote_accepted', jsonb_build_object('project_id', project_id, 'quote_id', id) from upd;
  end if;
  return new;
end $$;
drop trigger if exists trg_sync_selected_quote on public.budget_forecasts;
create trigger trg_sync_selected_quote after insert on public.budget_forecasts for each row execute function public.sync_selected_quote();

-- ───── 4) project completed → the chosen contractor is notified ─────
create or replace function public.notify_project_completed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, kind, payload)
    select q.contractor_id, 'project_completed', jsonb_build_object('project_id', new.id)
    from quotes q where q.project_id = new.id and q.contractor_id is not null and q.status = 'selected';
  return new;
end $$;
drop trigger if exists trg_notify_project_completed on public.renovation_projects;
create trigger trg_notify_project_completed after update of status on public.renovation_projects
  for each row when (new.status = 'done' and old.status is distinct from 'done') execute function public.notify_project_completed();

-- ───── 5) accepted projects, for the contractor (privacy-minimised: request payload only, no address/name/floor plan) ─────
create or replace function public.contractor_projects() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'project_id', q.project_id, 'quote_id', q.id, 'status', p.status, 'accepted_at', q.created_at,
      'area', r.area, 'payload', r.payload, 'start_date', p.start_date, 'end_date', p.end_date,
      'milestones', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'due_date', m.due_date, 'done', m.done) order by m.due_date), '[]'::jsonb)
                     from milestones m where m.project_id = p.id)
    ) order by q.created_at desc), '[]'::jsonb)
  from quotes q
  join renovation_projects p on p.id = q.project_id
  left join quote_requests r on r.id = q.quote_request_id
  where q.contractor_id = auth.uid() and q.status = 'selected' $$;
revoke all on function public.contractor_projects() from public, anon;
grant execute on function public.contractor_projects() to authenticated;

-- the request photos the owner approved stay readable by the accepted contractor even after the request is closed
create or replace function public.contractor_can_read_photo(obj_name text) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from quote_requests r where r.status = 'open' and r.payload->'photoPaths' ? obj_name and public.contractor_matches_request(r.id))
       or exists (select 1 from quote_requests r join quotes q on q.quote_request_id = r.id
                  where q.contractor_id = auth.uid() and q.status = 'selected' and r.payload->'photoPaths' ? obj_name) $$;

-- ───── 6) reviews: only the owner of a COMPLETED project, only for the contractor whose quote was selected ─────
drop policy if exists reviews_owner_insert on public.reviews;
drop policy if exists reviews_owner_update on public.reviews;
create policy reviews_owner_insert on public.reviews for insert to authenticated with check (
  public.is_project_owner(project_id)
  and exists (select 1 from public.renovation_projects p where p.id = reviews.project_id and p.status = 'done')
  and exists (select 1 from public.quotes q where q.project_id = reviews.project_id and q.contractor_id = reviews.contractor_id and q.status = 'selected'));
create policy reviews_owner_update on public.reviews for update to authenticated
  using (public.is_project_owner(project_id)) with check (public.is_project_owner(project_id));

create or replace function public.notify_review() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, kind, payload) values (new.contractor_id, 'review_received', jsonb_build_object('project_id', new.project_id));
  return new;
end $$;
drop trigger if exists trg_notify_review on public.reviews;
create trigger trg_notify_review after insert on public.reviews for each row execute function public.notify_review();

-- ───── 7) contractor portfolio (visible to signed-in users) and private documents (own + admin only) ─────
create table if not exists public.contractor_portfolio (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete cascade,
  storage_path text not null, caption text, created_at timestamptz not null default now());
alter table public.contractor_portfolio enable row level security;
drop policy if exists portfolio_read on public.contractor_portfolio;
drop policy if exists portfolio_insert on public.contractor_portfolio;
drop policy if exists portfolio_delete on public.contractor_portfolio;
create policy portfolio_read on public.contractor_portfolio for select to authenticated using (true);
create policy portfolio_insert on public.contractor_portfolio for insert to authenticated with check (
  contractor_id = auth.uid() and storage_path like auth.uid()::text || '/%'
  and (select count(*) from public.contractor_portfolio p where p.contractor_id = auth.uid()) < 12);
create policy portfolio_delete on public.contractor_portfolio for delete to authenticated using (contractor_id = auth.uid());

create table if not exists public.contractor_documents (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete cascade,
  kind text not null check (kind in ('license', 'insurance', 'certificate', 'other')),
  title text not null check (char_length(title) between 1 and 120),
  storage_path text not null, created_at timestamptz not null default now());
alter table public.contractor_documents enable row level security;
drop policy if exists cdocs_read on public.contractor_documents;
drop policy if exists cdocs_insert on public.contractor_documents;
drop policy if exists cdocs_delete on public.contractor_documents;
create policy cdocs_read on public.contractor_documents for select to authenticated using (contractor_id = auth.uid() or public.is_admin());
create policy cdocs_insert on public.contractor_documents for insert to authenticated with check (
  contractor_id = auth.uid() and storage_path like auth.uid()::text || '/%'
  and (select count(*) from public.contractor_documents d where d.contractor_id = auth.uid()) < 10);
create policy cdocs_delete on public.contractor_documents for delete to authenticated using (contractor_id = auth.uid());

-- ───── 8) message images (a thread = project + contractor; path "<project_id>/<contractor_id>/<file>") ─────
alter table public.messages add column if not exists attachments text[] not null default '{}';

create or replace function public.can_use_thread(pid uuid, cid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_project_owner(pid) or (cid = auth.uid() and (
    exists (select 1 from quote_requests r where r.project_id = pid and public.contractor_matches_request(r.id))
    or exists (select 1 from quotes q where q.project_id = pid and q.contractor_id = auth.uid()))) $$;

create or replace function public.can_access_thread_file(obj_name text, for_write boolean) returns boolean language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(obj_name, '/'); uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if array_length(parts, 1) is distinct from 3 or parts[1] !~ uuid_re or parts[2] !~ uuid_re then return false; end if;
  if for_write then return public.can_use_thread(parts[1]::uuid, parts[2]::uuid); end if;
  return public.is_project_owner(parts[1]::uuid) or parts[2]::uuid = auth.uid();
end $$;

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and contractor_id is not null and public.can_use_thread(project_id, contractor_id)
  and cardinality(attachments) <= 4
  and not exists (select 1 from unnest(attachments) a where a not like project_id::text || '/' || contractor_id::text || '/%'));

-- ───── 9) Storage buckets + policies (private; limits enforced by the bucket itself) ─────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('message-images', 'message-images', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('contractor-portfolio', 'contractor-portfolio', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('contractor-docs', 'contractor-docs', false, 10485760, array['image/png', 'image/jpeg', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "thread files read" on storage.objects;
drop policy if exists "thread files insert" on storage.objects;
create policy "thread files read" on storage.objects for select to authenticated using (bucket_id = 'message-images' and public.can_access_thread_file(name, false));
create policy "thread files insert" on storage.objects for insert to authenticated with check (bucket_id = 'message-images' and public.can_access_thread_file(name, true));

drop policy if exists "portfolio read" on storage.objects;
drop policy if exists "portfolio insert" on storage.objects;
drop policy if exists "portfolio delete" on storage.objects;
create policy "portfolio read" on storage.objects for select to authenticated using (bucket_id = 'contractor-portfolio');
create policy "portfolio insert" on storage.objects for insert to authenticated with check (bucket_id = 'contractor-portfolio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "portfolio delete" on storage.objects for delete to authenticated using (bucket_id = 'contractor-portfolio' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "cdocs read" on storage.objects;
drop policy if exists "cdocs insert" on storage.objects;
drop policy if exists "cdocs delete" on storage.objects;
create policy "cdocs read" on storage.objects for select to authenticated using (bucket_id = 'contractor-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "cdocs insert" on storage.objects for insert to authenticated with check (bucket_id = 'contractor-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "cdocs delete" on storage.objects for delete to authenticated using (bucket_id = 'contractor-docs' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
