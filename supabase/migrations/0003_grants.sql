-- Table-level privileges. RLS still decides WHICH ROWS a user can touch; without these grants every query fails with 42501.
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.market_prices, public.work_categories, public.contractors, public.reviews to anon;

-- Users may change only their display name, never their role.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;
-- Profiles are created only by the signup trigger, never directly by clients.
revoke insert, delete on public.profiles from authenticated;

-- Same for future tables created in this schema.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
