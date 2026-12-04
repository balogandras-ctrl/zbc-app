-- Minimal stand-in for the parts of Supabase the schema migration touches, so it can be loaded and tested on a
-- plain PostgreSQL (see supabase/tests/README in the main README). NOT for a real Supabase project.
create schema extensions;
create schema auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
create table auth.users (
  id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, email text unique, encrypted_password text,
  email_confirmed_at timestamptz, banned_until timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, last_sign_in_at timestamptz,
  created_at timestamptz, updated_at timestamptz, confirmation_token text, recovery_token text, email_change text, email_change_token_new text);
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users (id) on delete cascade,
  provider_id text, provider text, identity_data jsonb, created_at timestamptz, updated_at timestamptz);
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users (id) on delete cascade);
-- the signed-in user of a test is whatever `set zbc.uid = '...'` says
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('zbc.uid', true), '')::uuid $$;
-- stand-ins for pgcrypto (the test runner skips the create extension line); NOT real password hashing
create function extensions.gen_salt(text) returns text language sql as $$ select 'stub' $$;
create function extensions.crypt(pw text, salt text) returns text language sql as $$ select 'stub$' || md5(pw) $$;
-- Supabase's default grants: the browser roles may touch everything in `public`; RLS and the function grants decide
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
