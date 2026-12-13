-- Contractor marketplace: privacy-minimised quote requests, contractor quotes, messaging, notifications, admin verification.
-- Review carefully: this has NOT been executed against a live database by the author.

alter table public.quote_requests add column if not exists payload jsonb not null default '{}'::jsonb;   -- the ONLY data contractors can see (no address, no floor plan)
alter table public.quote_requests add column if not exists categories text[] not null default '{}';
alter table public.messages add column if not exists contractor_id uuid references public.contractors(id) on delete cascade; -- thread key (project + contractor)

-- ───── helpers (security definer so policies can consult tables the caller cannot read directly) ─────
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;

-- A contractor matches an OPEN request when the request area is one of their service areas and a specialty overlaps the requested categories.
create or replace function public.contractor_matches_request(rid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from quote_requests r join contractors c on c.id = auth.uid()
     where r.id = rid and r.status = 'open' and r.area = any (c.service_areas)
       and exists (select 1 from contractor_specialties s where s.contractor_id = c.id and s.category = any (r.categories))) $$;

create or replace function public.contractor_can_read_photo(obj_name text) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from quote_requests r where r.status = 'open' and r.payload->'photoPaths' ? obj_name and public.contractor_matches_request(r.id)) $$;

create or replace function public.admin_set_verified(cid uuid, v boolean) returns void language plpgsql security definer set search_path = public as
$$ begin
     if not public.is_admin() then raise exception 'not allowed'; end if;
     update contractors set verified = v, verified_at = case when v then now() else null end where id = cid;
   end $$;

-- ───── contractors: self-managed profile, but verification is admin-only (column privileges + RPC) ─────
drop policy if exists contractors_self on public.contractors;
create policy contractors_insert on public.contractors for insert to authenticated with check (id = auth.uid() and verified = false and verified_at is null);
create policy contractors_update on public.contractors for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.contractors from authenticated;
grant update (business_name, description, experience_years, service_areas) on public.contractors to authenticated;

-- ───── quote requests: contractors see only open, matching requests ─────
drop policy if exists qr_contractor_read on public.quote_requests;
create policy qr_contractor_match on public.quote_requests for select to authenticated using (public.contractor_matches_request(id));

-- ───── quotes: owners see submitted quotes (never drafts) and manage only their own external quotes ─────
drop policy if exists quotes_owner on public.quotes;
create policy quotes_owner_select on public.quotes for select to authenticated using (public.is_project_owner(project_id) and status <> 'draft');
create policy quotes_owner_insert on public.quotes for insert to authenticated with check (public.is_project_owner(project_id) and contractor_id is null);
create policy quotes_owner_update on public.quotes for update to authenticated using (public.is_project_owner(project_id) and contractor_id is null) with check (public.is_project_owner(project_id) and contractor_id is null);
create policy quotes_owner_delete on public.quotes for delete to authenticated using (public.is_project_owner(project_id) and contractor_id is null);
create policy quotes_contractor on public.quotes for all to authenticated
  using (contractor_id = auth.uid())
  with check (contractor_id = auth.uid() and exists (select 1 from quote_requests r where r.id = quote_request_id and r.project_id = quotes.project_id and public.contractor_matches_request(r.id)));

drop policy if exists quote_items_owner on public.quote_items;
create policy quote_items_owner_select on public.quote_items for select to authenticated using (exists (select 1 from quotes q where q.id = quote_id and public.is_project_owner(q.project_id) and q.status <> 'draft'));
create policy quote_items_owner_write on public.quote_items for all to authenticated using (exists (select 1 from quotes q where q.id = quote_id and public.is_project_owner(q.project_id) and q.contractor_id is null)) with check (exists (select 1 from quotes q where q.id = quote_id and public.is_project_owner(q.project_id) and q.contractor_id is null));
create policy quote_items_contractor on public.quote_items for all to authenticated using (exists (select 1 from quotes q where q.id = quote_id and q.contractor_id = auth.uid())) with check (exists (select 1 from quotes q where q.id = quote_id and q.contractor_id = auth.uid()));

-- ───── messages: one thread per (project, contractor) ─────
drop policy if exists messages_party on public.messages;
create policy messages_select on public.messages for select to authenticated using (public.is_project_owner(project_id) or contractor_id = auth.uid());
create policy messages_insert on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and contractor_id is not null and (
    public.is_project_owner(project_id)
    or (contractor_id = auth.uid() and (
         exists (select 1 from quote_requests r where r.project_id = messages.project_id and public.contractor_matches_request(r.id))
         or exists (select 1 from quotes q where q.project_id = messages.project_id and q.contractor_id = auth.uid())))));

-- ───── contractors may read ONLY the photos the owner approved for an open, matching request ─────
drop policy if exists "contractor read approved photos" on storage.objects;
create policy "contractor read approved photos" on storage.objects for select to authenticated
  using (bucket_id = 'project-photos' and public.contractor_can_read_photo(name));

-- ───── notifications (written only by triggers) ─────
create or replace function public.notify_quote_submitted() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.contractor_id is not null and new.status = 'submitted' and (tg_op = 'INSERT' or old.status is distinct from 'submitted') then
    insert into notifications (user_id, kind, payload)
    select p.owner_id, 'quote_received', jsonb_build_object('project_id', new.project_id, 'quote_id', new.id, 'contractor_id', new.contractor_id)
    from renovation_projects p where p.id = new.project_id;
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_quote on public.quotes;
create trigger trg_notify_quote after insert or update on public.quotes for each row execute function public.notify_quote_submitted();

create or replace function public.notify_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, kind, payload)
  select case when new.sender_id = new.contractor_id then p.owner_id else new.contractor_id end, 'message',
         jsonb_build_object('project_id', new.project_id, 'contractor_id', new.contractor_id)
  from renovation_projects p where p.id = new.project_id;
  return new;
end $$;
drop trigger if exists trg_notify_message on public.messages;
create trigger trg_notify_message after insert on public.messages for each row execute function public.notify_message();

create or replace function public.notify_new_request() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'open' then
    insert into notifications (user_id, kind, payload)
    select c.id, 'new_request', jsonb_build_object('request_id', new.id)
    from contractors c
    where new.area = any (c.service_areas)
      and exists (select 1 from contractor_specialties s where s.contractor_id = c.id and s.category = any (new.categories));
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_request on public.quote_requests;
create trigger trg_notify_request after insert on public.quote_requests for each row execute function public.notify_new_request();

-- Admins may list every contractor (already publicly readable) and verify via public.admin_set_verified(). Promote an admin manually:
--   update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
