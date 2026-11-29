-- Creates a profile row for every new auth user. Role comes from signup metadata but can ONLY be owner/contractor;
-- 'admin' can never be self-assigned (promote admins manually with the service role / SQL editor).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, full_name)
  values (new.id,
          case when new.raw_user_meta_data->>'role' = 'contractor' then 'contractor'::user_role else 'owner'::user_role end,
          new.raw_user_meta_data->>'full_name');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
