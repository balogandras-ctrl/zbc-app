-- Demo data for a LOCAL Supabase (`supabase db reset` runs this file). Invented people only; never run it on the
-- live project. Every demo account logs in with the password  Demo1234!
-- Not verified against a running Supabase from this repository: if a newer Auth version adds required columns
-- to auth.users, create the accounts on the Auth page instead and keep only the part from "club data" down.
do $$
declare
  demo constant text[][] := array[
    ['admin@zbc.test', 'Minta Admin',  'Zen Business Club', 'Klubvezető',  '+36 30 000 0001'],
    ['anna@zbc.test',  'Minta Anna',   'Anna Design Kft.',  'Ügyvezető',   '+36 30 000 0002'],
    ['bela@zbc.test',  'Minta Béla',   'Béla Építő Bt.',    'Tulajdonos',  '+36 30 000 0003']];
  v_id uuid;
begin
  for i in 1 .. array_length(demo, 1) loop
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                            created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', demo[i][1], extensions.crypt('Demo1234!', extensions.gen_salt('bf')), now(),
            '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, 'email', jsonb_build_object('sub', v_id::text, 'email', demo[i][1], 'email_verified', true), now(), now());
    -- club data: the profile row was created by the sign-up trigger
    update public.profiles set full_name = demo[i][2], first_name = split_part(demo[i][2], ' ', 2), company_name = demo[i][3], job_title = demo[i][4],
                               phone = demo[i][5], contact_email = demo[i][1], show_phone = true, membership_tier = 'ZBC',
                               profile_image_url = 'https://api.dicebear.com/9.x/initials/png?seed=' || replace(demo[i][2], ' ', '+'),
                               role = case when i = 1 then 'ADMIN' else 'USER' end, app_base_until = now() + interval '1 year'
     where id = v_id;
  end loop;
  insert into public.contacts (owner_user_id, contact_user_id)
    select a.id, b.id from public.profiles a, public.profiles b where a.email like '%@zbc.test' and b.email like '%@zbc.test' and a.id <> b.id;
  insert into public.events (title, description, location, starts_at, ends_at)
    values ('Havi klubest', 'Kötetlen beszélgetés és bemutatkozások.', 'Budapest', date_trunc('day', now()) + interval '7 days 18 hours', date_trunc('day', now()) + interval '7 days 21 hours');
  insert into public.event_attendees (event_id, user_id) select e.id, p.id from public.events e, public.profiles p where p.email like '%@zbc.test';
  insert into public.allowed_members (email, full_name) values ('uj.tag@zbc.test', 'Minta Új Tag');
end $$;
