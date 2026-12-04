-- Loads the old ZBC data (CSV files in the current folder, see export.sh) into the Supabase schema.
--   * Accounts keep their id, e-mail and password (the old bcrypt hashes are what Supabase Auth uses too), so
--     members log in as before. Accounts without a password use "Elfelejtett jelszó" once.
--   * Deleted (anonymised) accounts come along, banned, because other members' cards point at them.
--   * Not imported: sessions, open QR codes, reset / verification tokens, Google Calendar links.
--   * Images are files: this script only writes image-map.csv (old file name -> bucket and new path) for upload-images.mjs.
begin;

create temp table l_users (id uuid, email text, password_hash text, role text, email_verified_at timestamptz, full_name text, first_name text, job_title text,
  company_name text, main_specialization text, phone text, contact_email text, website text, linkedin text, bio text, show_contact_email boolean, show_phone boolean,
  profile_image_key text, profile_image_url text, membership_tier text, tags text[], card_background_preset text, card_background_key text, app_base_until timestamptz,
  entitlements text[], calendar_token text, deleted_at timestamptz, created_at timestamptz) on commit drop;
create temp table l_allowed (email text, full_name text, used boolean, used_by uuid, created_by uuid, created_at timestamptz) on commit drop;
create temp table l_contacts (owner_user_id uuid, contact_user_id uuid, created_at timestamptz) on commit drop;
create temp table l_requests (id uuid, requester_id uuid, recipient_id uuid, status text, created_at timestamptz, responded_at timestamptz) on commit drop;
create temp table l_cards (id uuid, sender_id uuid, recipient_id uuid, message text, value_points smallint, client_op_id text, seen_at timestamptz, created_at timestamptz) on commit drop;
create temp table l_keti (name text, active boolean, weight numeric) on commit drop;
create temp table l_messages (id uuid, sender_id uuid, recipient_id uuid, body text, image_key text, client_op_id text, created_at timestamptz, read_at timestamptz,
  edited_at timestamptz, deleted_at timestamptz) on commit drop;
create temp table l_events (id uuid, title text, description text, location text, starts_at timestamptz, ends_at timestamptz, created_by uuid, created_at timestamptz, modified_at timestamptz) on commit drop;
create temp table l_attendees (event_id uuid, user_id uuid, created_at timestamptz) on commit drop;

\copy l_users from 'users.csv' csv header
\copy l_allowed from 'allowed_members.csv' csv header
\copy l_contacts from 'contacts.csv' csv header
\copy l_requests from 'connection_requests.csv' csv header
\copy l_cards from 'gratitude_cards.csv' csv header
\copy l_keti from 'keti_components.csv' csv header
\copy l_messages from 'messages.csv' csv header
\copy l_events from 'events.csv' csv header
\copy l_attendees from 'event_attendees.csv' csv header

-- an address that someone already registered in the new app (with another id) would collide: stop with a clear message
do $$
declare v text;
begin
  select string_agg(a.email, ', ') into v from auth.users a join l_users u on lower(u.email) = lower(a.email) and u.id <> a.id;
  if v is not null then raise exception 'These addresses already have a different account in Supabase; delete those test accounts first: %', v; end if;
end $$;

-- 1. logins (the sign-up trigger creates an empty profile row for each)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, banned_until, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', lower(u.email),
       case when u.deleted_at is null then u.password_hash end, u.email_verified_at, case when u.deleted_at is not null then 'infinity'::timestamptz end,
       '{"provider": "email", "providers": ["email"]}', '{}', u.created_at, now(), '', '', '', ''
  from l_users u on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email', jsonb_build_object('sub', u.id::text, 'email', lower(u.email), 'email_verified', u.email_verified_at is not null), u.created_at, now()
  from l_users u where u.deleted_at is null and not exists (select 1 from auth.identities i where i.user_id = u.id);

-- 2. profiles. Image file names move into the member's own folder (see the storage migration).
update public.profiles p set
  role = u.role, email_verified_at = u.email_verified_at, full_name = u.full_name, first_name = u.first_name, job_title = u.job_title, company_name = u.company_name,
  main_specialization = u.main_specialization, phone = u.phone, contact_email = lower(u.contact_email), website = u.website, linkedin = u.linkedin, bio = u.bio,
  show_contact_email = u.show_contact_email, show_phone = u.show_phone,
  profile_image_key = u.id || '/photo-' || u.profile_image_key, profile_image_url = u.profile_image_url,
  membership_tier = u.membership_tier, tags = u.tags, card_background_preset = u.card_background_preset, card_background_key = u.id || '/bg-' || u.card_background_key,
  app_base_until = u.app_base_until, entitlements = u.entitlements, calendar_token = u.calendar_token, deleted_at = u.deleted_at, created_at = u.created_at
  from l_users u where p.id = u.id;

-- 3. club data (ids kept; rows already present are left alone, so the script can be run again)
insert into public.allowed_members (email, full_name, used, used_by, created_by, created_at)
  select lower(email), full_name, used, used_by, created_by, created_at from l_allowed on conflict (email) do nothing;
insert into public.contacts select * from l_contacts on conflict do nothing;
insert into public.connection_requests (id, requester_id, recipient_id, status, created_at, responded_at) select * from l_requests on conflict do nothing;
insert into public.messages (id, sender_id, recipient_id, body, image_key, client_op_id, created_at, read_at, edited_at, deleted_at)
  select id, sender_id, recipient_id, body, sender_id || '/' || image_key, client_op_id, created_at, read_at, edited_at, deleted_at from l_messages on conflict do nothing;
insert into public.events (id, title, description, location, starts_at, ends_at, created_by, created_at, modified_at) select * from l_events on conflict do nothing;
insert into public.event_attendees select * from l_attendees on conflict do nothing;
update public.keti_components k set active = l.active, weight = l.weight from l_keti l where l.name = k.name;
-- last: the insert trigger recalculates every member's KETI score from the imported cards
insert into public.gratitude_cards (id, sender_id, recipient_id, message, value_points, client_op_id, seen_at, created_at) select * from l_cards on conflict do nothing;

-- 4. which image files to upload where
\copy (select profile_image_key as old_file, 'avatars' as bucket, id || '/photo-' || profile_image_key as new_path from l_users where profile_image_key is not null union all select card_background_key, 'avatars', id || '/bg-' || card_background_key from l_users where card_background_key is not null union all select image_key, 'message-images', sender_id || '/' || image_key from l_messages where image_key is not null and deleted_at is null) to 'image-map.csv' csv header

select (select count(*) from l_users) as accounts,
       (select count(*) from l_users where deleted_at is null and password_hash is not null) as can_log_in,
       (select count(*) from l_users where deleted_at is null and password_hash is null) as must_reset_password,
       (select count(*) from l_users where deleted_at is null and email_verified_at is null) as email_not_confirmed,
       (select count(*) from public.contacts) as contact_rows, (select count(*) from public.gratitude_cards) as cards,
       (select count(*) from public.messages) as messages, (select count(*) from public.events) as events;
commit;
