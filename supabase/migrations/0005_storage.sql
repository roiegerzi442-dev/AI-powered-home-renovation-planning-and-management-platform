-- Private Storage buckets. Files live under "<user_id>/<property-or-project-id>/<file>"; only that user can read/write them.
-- MIME types and size limits are enforced by the bucket itself (server side), not just by the browser.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('floor-plans', 'floor-plans', false, 10485760, array['image/png','image/jpeg','application/pdf']),
  ('project-photos', 'project-photos', false, 8388608, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "owner read own files" on storage.objects;
drop policy if exists "owner insert own files" on storage.objects;
drop policy if exists "owner update own files" on storage.objects;
drop policy if exists "owner delete own files" on storage.objects;

create policy "owner read own files" on storage.objects for select to authenticated
  using (bucket_id in ('floor-plans','project-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner insert own files" on storage.objects for insert to authenticated
  with check (bucket_id in ('floor-plans','project-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner update own files" on storage.objects for update to authenticated
  using (bucket_id in ('floor-plans','project-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner delete own files" on storage.objects for delete to authenticated
  using (bucket_id in ('floor-plans','project-photos') and (storage.foldername(name))[1] = auth.uid()::text);
