-- Behaviour check of the API functions. Load local_stub.sql and the schema migration into an empty database first,
-- then run this file with psql -v ON_ERROR_STOP=1. Every step asserts; the script ends with "smoke ok".
\set ON_ERROR_STOP 1

create function pg_temp.login(p uuid) returns void language sql as $$ select set_config('zbc.uid', coalesce(p::text, ''), false) $$;
/** Runs a statement that must fail with the given error code (the `detail` of private.fail). */
create function pg_temp.must_fail(p_sql text, p_code text) returns void language plpgsql as $$
declare v_detail text;
begin
  begin execute p_sql;
  exception when others then
    get stacked diagnostics v_detail = pg_exception_detail;
    assert v_detail = p_code, format('expected %s, got %s (%s)', p_code, v_detail, sqlerrm);
    return;
  end;
  raise exception 'expected % but the statement succeeded: %', p_code, p_sql;
end $$;

do $$
declare
  a uuid; b uuid; c uuid; adm uuid;
  j jsonb; tok text; ev uuid; mid uuid;
  complete constant jsonb := '{"companyName": "Teszt Kft.", "jobTitle": "Ügyvezető", "phone": "+36 30 123 4567", "showPhone": true}';
begin
  -- sign-up: whitelist name is taken over, the entry is used up
  insert into allowed_members (email, full_name) values ('anna@example.test', 'Teszt Anna');
  assert allowed_member_status('ANNA@example.test') = 'ok';
  assert allowed_member_status('nobody@example.test') = 'not_allowed';
  insert into auth.users (email, encrypted_password, email_confirmed_at) values ('anna@example.test', extensions.crypt('Secret123!', extensions.gen_salt('bf')), now()) returning id into a;
  insert into auth.users (email, email_confirmed_at) values ('bela@example.test', now()) returning id into b;
  insert into auth.users (email) values ('cili@example.test') returning id into c;                 -- not confirmed yet
  insert into auth.users (email, email_confirmed_at) values ('admin@example.test', now()) returning id into adm;
  update profiles set role = 'ADMIN' where id = adm;
  assert (select full_name from profiles where id = a) = 'Teszt Anna';
  assert allowed_member_status('anna@example.test') = 'used';

  -- nobody signed in / unverified
  perform pg_temp.login(null);
  perform pg_temp.must_fail('select me()', 'UNAUTHORIZED');
  perform pg_temp.login(c);
  assert (me() ->> 'emailVerified')::boolean = false;
  perform pg_temp.must_fail('select list_contacts()', 'EMAIL_NOT_VERIFIED');
  update auth.users set email_confirmed_at = now() where id = c;                                  -- confirmation link clicked
  assert (me() ->> 'emailVerified')::boolean;

  -- profile edit: only the listed fields, never the role
  perform pg_temp.login(a);
  perform pg_temp.must_fail($q$select update_me('{"role": "ADMIN"}')$q$, 'VALIDATION');
  perform pg_temp.must_fail($q$select update_me('{"phone": "abc"}')$q$, 'VALIDATION');
  perform pg_temp.must_fail('select qr_issue()', 'PROFILE_INCOMPLETE');
  perform pg_temp.must_fail(format($q$select set_photo('%s/photo-00000000-0000-0000-0000-000000000000.jpg')$q$, b), 'BAD_KEY');   -- someone else's folder
  perform update_me(complete || '{"contactEmail": "Anna@Example.test", "bio": "Szia"}');
  j := set_photo(a || '/photo-00000000-0000-0000-0000-000000000000.jpg');
  assert (j ->> 'profileComplete')::boolean and j ->> 'contactEmail' = 'anna@example.test', j::text;
  perform pg_temp.login(b);
  perform update_me(complete || '{"fullName": "Teszt Béla", "contactEmail": "bela@example.test"}');
  perform set_photo(b || '/photo-00000000-0000-0000-0000-000000000001.png');
  perform pg_temp.login(c);
  perform update_me(complete || '{"fullName": "Teszt Cili", "contactEmail": "cili@example.test"}');
  perform set_photo(c || '/photo-00000000-0000-0000-0000-000000000002.webp');

  -- QR exchange: A issues, B previews (no contact data) and requests, C finds it taken, A approves
  perform pg_temp.login(a);
  tok := qr_issue() ->> 'token';
  assert qr_mine() ->> 'status' = 'open';
  assert qr_preview(tok) ->> 'status' = 'self';
  perform pg_temp.login(b);
  j := qr_preview(tok);
  assert j ->> 'status' = 'ok' and j -> 'issuer' ->> 'phone' is null and j -> 'issuer' ->> 'fullName' = 'Teszt Anna', j::text;
  assert qr_request(tok) ->> 'status' = 'pending_approval';
  assert qr_request(tok) ->> 'status' = 'pending_approval';                                       -- idempotent
  perform pg_temp.login(c);
  perform pg_temp.must_fail(format('select qr_request(%L)', tok), 'QR_USED');
  perform pg_temp.must_fail('select qr_preview(''short'')', 'VALIDATION');
  perform pg_temp.login(a);
  assert qr_mine() ->> 'status' = 'requested';
  assert get_notifications() -> 'items' -> 0 ->> 'type' = 'qr_request';
  j := qr_approve();
  assert j -> 'contact' ->> 'phone' = '+36 30 123 4567' and j -> 'contact' ->> 'contactEmail' is null, j::text;   -- e-mail is hidden by default
  assert (select count(*) from contacts) = 2;
  assert qr_mine() ->> 'status' = 'redeemed';
  perform pg_temp.login(b);
  assert qr_preview(tok) ->> 'status' = 'already_redeemed';
  assert jsonb_array_length(list_contacts() -> 'items') = 1 and get_contact(a) ->> 'fullName' = 'Teszt Anna';
  assert jsonb_array_length(list_contacts('nincs ilyen') -> 'items') = 0;
  perform pg_temp.must_fail(format('select get_contact(%L)', c), 'NOT_FOUND');

  -- Kapcsolatkereső: C asks A, A accepts
  perform pg_temp.login(c);
  j := connection_search('anna');
  assert jsonb_array_length(j) = 1 and j -> 0 ->> 'relation' = 'none', j::text;
  j := connection_request(a);
  assert j ->> 'status' = 'pending' and connection_request(a) ->> 'id' = j ->> 'id';              -- idempotent
  assert connection_search('') @> '[{"relation": "pending_out"}]';
  perform pg_temp.must_fail(format('select connection_answer(%L, true)', j ->> 'id'), 'NOT_FOUND');   -- only the recipient answers
  perform pg_temp.login(a);
  assert jsonb_array_length(connection_requests() -> 'incoming') = 1;
  assert connection_answer((j ->> 'id')::uuid, true) ->> 'status' = 'accepted';
  perform pg_temp.must_fail(format('select connection_answer(%L, true)', j ->> 'id'), 'ALREADY_ANSWERED');
  assert (select count(*) from contacts) = 4;

  -- messages: only between mutual contacts
  perform pg_temp.login(b);
  perform pg_temp.must_fail(format('select send_message(%L, ''szia'')', c), 'NOT_CONNECTED');
  j := send_message(a, '  szia  ', null, 'op-12345678');
  assert j ->> 'body' = 'szia' and send_message(a, 'szia', null, 'op-12345678') ->> 'id' = j ->> 'id';   -- retry stores nothing twice
  mid := (j ->> 'id')::uuid;
  assert edit_message(a, mid, 'szia!') ->> 'editedAt' is not null;
  perform pg_temp.login(a);
  assert (get_notifications() ->> 'unreadMessages')::int = 1;
  perform pg_temp.must_fail(format('select edit_message(%L, %L, ''x'')', b, mid), 'NOT_FOUND');     -- not my message
  j := get_thread(b);
  assert (j ->> 'canWrite')::boolean and j -> 'items' -> 0 ->> 'body' = 'szia!' and j ->> 'nextBefore' is null, j::text;
  assert (get_notifications() ->> 'unreadMessages')::int = 0;                                      -- opening the thread marked it read
  assert list_conversations() -> 'items' -> 0 -> 'peer' ->> 'fullName' = 'Teszt Béla';
  perform pg_temp.login(b);
  assert unsend_message(a, mid) ->> 'body' is null;

  -- gratitude cards and KETI
  perform pg_temp.login(a);
  perform pg_temp.must_fail(format('select send_card(%L, 5, ''köszi'')', a), 'SELF_CARD');
  perform pg_temp.must_fail(format('select send_card(%L, 6, ''köszi'')', b), 'VALIDATION');
  j := send_card(b, 5, 'Köszönöm!', 'card-0001');
  assert send_card(b, 5, 'Köszönöm!', 'card-0001') ->> 'id' = j ->> 'id' and (select count(*) from gratitude_cards) = 1;
  -- one card in a club of 4: recipient = (1/1*40 + 5/5*40) * 4 = 320, sender = 1/1*20*4 = 80
  assert (select keti_score from profiles where id = b) = 320 and (select keti_score from profiles where id = a) = 80;
  j := my_stats();
  assert (j ->> 'rank')::int = 2 and (j ->> 'memberCount')::int = 4 and j -> 'topKeti' -> 0 ->> 'fullName' = 'Teszt Béla', j::text;
  perform pg_temp.login(b);
  assert get_notifications() @> '{"items": [{"type": "gratitude_card", "valuePoints": 5}]}';
  assert jsonb_array_length(my_cards('received') -> 'items') = 1 and jsonb_array_length(my_cards('sent') -> 'items') = 0;
  perform cards_seen();
  assert (get_notifications() ->> 'unread')::int = 0;

  -- home access: free finder, app base services, entitlement keys
  j := home() -> 'access' -> 'decisions';
  assert j -> 'service:kapcsolatkereso' ->> 'status' = 'available' and j -> 'service:targyalo' ->> 'reason' = 'missing_subscription'
     and j -> 'module:grow' ->> 'reason' = 'missing_membership' and (select count(*) from jsonb_object_keys(j)) = 18, j::text;
  perform pg_temp.must_fail('select feature(''modules'', ''grow'')', 'ACCESS_DENIED');
  perform pg_temp.must_fail('select feature(''modules'', ''nope'')', 'NOT_FOUND');
  perform pg_temp.must_fail(format($q$select admin_update_user(%L, '{"role": "ADMIN"}')$q$, b), 'ADMIN_ONLY');

  -- admin: members, entitlements, events, whitelist
  perform pg_temp.login(adm);
  assert (admin_users('béla') ->> 'total')::int = 1 and (admin_users() ->> 'total')::int = 4;
  perform pg_temp.must_fail(format($q$select admin_update_user(%L, '{"role": "USER"}')$q$, adm), 'SELF_DEMOTE');
  perform pg_temp.must_fail(format($q$select admin_update_user(%L, '{"entitlements": ["service:targyalo"]}')$q$, b), 'VALIDATION');   -- not a grantable key
  j := admin_update_user(b, jsonb_build_object('membershipTier', 'ZBC', 'tags', '["alapító"]'::jsonb, 'entitlements', '["module:grow"]'::jsonb, 'appBaseUntil', now() + interval '1 day'));
  assert j ->> 'membershipTier' = 'ZBC', j::text;
  assert (admin_stats() ->> 'connections')::int = 2;
  j := admin_save_event(null, jsonb_build_object('title', 'Klubest', 'startsAt', now() + interval '2 days', 'attendeeIds', jsonb_build_array(b, a)));
  ev := (j ->> 'id')::uuid;
  assert jsonb_array_length(j -> 'attendees') = 2;
  assert admin_save_event(ev, jsonb_build_object('location', 'Budapest', 'attendeeIds', jsonb_build_array(b))) ->> 'title' = 'Klubest';
  perform pg_temp.must_fail($q$select admin_save_event(null, '{"title": ""}')$q$, 'VALIDATION');
  perform admin_add_allowed_member('Uj.Tag@example.test', 'Új Tag');
  assert jsonb_array_length(admin_allowed_members()) = 2;
  perform pg_temp.login(b);
  j := home() -> 'access';
  assert j -> 'decisions' -> 'service:targyalo' ->> 'status' = 'available' and (j ->> 'canPurchaseMatcha')::boolean and feature('modules', 'grow') ->> 'status' = 'available', j::text;
  assert my_card() -> 'badges' = '["founder", "member"]';
  j := list_events() -> 'items' -> 0;
  assert (j ->> 'attending')::boolean and j ->> 'location' = 'Budapest' and jsonb_array_length(j -> 'attendees') = 1, j::text;
  tok := calendar_token() ->> 'token';
  assert calendar_token() ->> 'token' = tok and calendar_token(true) ->> 'token' <> tok;
  assert calendar_feed(tok) is null and calendar_feed(calendar_token() ->> 'token') -> 'events' -> 0 ->> 'title' = 'Klubest';
  perform pg_temp.login(adm);
  perform admin_delete_event(ev);

  -- account deletion: password checked, profile anonymised, contacts gone, login dead, statistics kept
  perform pg_temp.login(a);
  perform pg_temp.must_fail('select delete_account(''wrong'')', 'WRONG_PASSWORD');
  perform delete_account('Secret123!');
  perform pg_temp.must_fail('select me()', 'UNAUTHORIZED');
  assert (select full_name = 'Törölt tag' and phone is null and deleted_at is not null from profiles where id = a);
  assert (select encrypted_password is null and banned_until = 'infinity' from auth.users where id = a);
  assert (select count(*) from contacts where a in (owner_user_id, contact_user_id)) = 0 and (select count(*) from gratitude_cards) = 1;
  perform pg_temp.login(b);
  assert (get_thread(a) ->> 'canWrite')::boolean = false and (my_stats() ->> 'memberCount')::int = 3;
end $$;

-- the browser roles: tables are closed, private helpers and signed-out calls are refused
set role anon;
do $$ begin
  assert (select count(*) from public.profiles) = 0;
  begin perform public.me(); raise exception 'anon could call me()'; exception when insufficient_privilege then null; end;
  perform public.allowed_member_status('x@example.test');
end $$;
reset role;
set role authenticated;   -- still signed in as the last member of the block above
do $$ begin
  assert (select count(*) from public.gratitude_cards) = 0 and (select count(*) from public.profiles) = 1;   -- RLS: only the own profile row
  begin perform private.new_token(); raise exception 'private helper callable'; exception when insufficient_privilege then null; end;
  begin perform public.calendar_feed('x'); raise exception 'calendar_feed callable'; exception when insufficient_privilege then null; end;
  begin update public.profiles set role = 'ADMIN'; exception when insufficient_privilege then null; end;
  assert (select count(*) from public.profiles where role = 'ADMIN') = 0;
end $$;
reset role;
select 'smoke ok' as result;
