-- =====================================================================
-- ZBC (Zen Business Club) app on Supabase.
--
-- How the backend is organised:
--   * Accounts are Supabase Auth users. Every auth user gets a row in public.profiles (trigger below).
--   * The app never reads or writes tables directly. Every screen calls a function in the `public` schema
--     (supabase.rpc('...')). Each function first works out who is calling (auth.uid()), checks what they are
--     allowed to do, and returns JSON in the shape the screens use (src/api/types.ts).
--   * Row Level Security is ON for every table with (almost) no policies, so a direct table request from the
--     browser returns nothing. The functions are SECURITY DEFINER and are the only way in.
--   * Helpers that must not be callable from the browser live in the `private` schema.
--   * Errors for the user are raised by private.fail(code, message, status); the client turns them into ApiError.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;   -- crypt(): password check in delete_account
create schema if not exists private;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table public.profiles (
  id                      uuid primary key references auth.users (id) on delete cascade,
  email                   text not null unique,
  role                    text not null default 'USER' check (role in ('USER', 'ADMIN')),
  email_verified_at       timestamptz,
  full_name               text,
  first_name              text,          -- greeting name; never derived from full_name (Hungarian order: surname first)
  job_title               text,
  company_name            text,
  main_specialization     text,
  phone                   text,
  contact_email           text,
  website                 text,
  linkedin                text,
  bio                     text check (bio is null or char_length(bio) <= 300),
  show_contact_email      boolean not null default false,
  show_phone              boolean not null default false,
  profile_image_key       text,          -- path in the `avatars` storage bucket
  profile_image_url       text,          -- absolute URL of an imported (legacy) photo
  membership_tier         text not null default 'FREE' check (membership_tier in ('FREE', 'PAID', 'ZBC')),  -- card stripe; set by admins
  tags                    text[] not null default '{}',                                                   -- admin tags ("alapító" -> founder badge)
  card_background_preset  text,          -- null = the tier's default background
  card_background_key     text,          -- uploaded background image (path in `avatars`)
  app_base_until          timestamptz,   -- paid app base subscription; null = never had one, past = expired
  entitlements            text[] not null default '{}',   -- admin-granted keys: 'service:matcha', 'module:grow', ...
  calendar_token          text unique,   -- secret of the member's iCalendar feed
  keti_score              numeric(12, 4) not null default 0,
  keti_given_cards        integer not null default 0,
  keti_received_cards     integer not null default 0,
  keti_received_value     numeric(12, 2) not null default 0,
  deleted_at              timestamptz,   -- deleted accounts are anonymised, not removed (other members' statistics stay consistent)
  created_at              timestamptz not null default now(),
  modified_at             timestamptz not null default now()
);
create index idx_profiles_full_name on public.profiles (lower(full_name));

-- Sign-up whitelist ("Engedélyezett tagok"): a listed e-mail gets its name pre-filled on first login.
create table public.allowed_members (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (email = lower(email)),
  full_name   text,
  used        boolean not null default false,
  used_by     uuid references public.profiles (id) on delete set null,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- "Névjegyeim": one row per direction; both rows are written together when an exchange is approved.
create table public.contacts (
  owner_user_id    uuid not null references public.profiles (id) on delete cascade,
  contact_user_id  uuid not null references public.profiles (id) on delete cascade,
  created_at       timestamptz not null default now(),
  primary key (owner_user_id, contact_user_id),
  constraint chk_contacts_not_self check (owner_user_id <> contact_user_id)
);
create index idx_contacts_owner_created on public.contacts (owner_user_id, created_at desc);

-- QR exchange: A issues a 10-minute single-use code (only its hash is stored), B scans and requests, A approves.
create table public.qr_shares (
  id                    uuid primary key default gen_random_uuid(),
  token_hash            text not null unique,
  issuer_user_id        uuid not null references public.profiles (id) on delete cascade,
  created_at            timestamptz not null default now(),
  expires_at            timestamptz not null,
  revoked_at            timestamptz,
  requested_at          timestamptz,
  requested_by_user_id  uuid references public.profiles (id) on delete set null,
  declined_at           timestamptz,
  redeemed_at           timestamptz,
  redeemed_by_user_id   uuid references public.profiles (id) on delete cascade,
  constraint chk_qr_redeem_pair check ((redeemed_at is null) = (redeemed_by_user_id is null)),
  constraint chk_qr_not_self check (redeemed_by_user_id is null or redeemed_by_user_id <> issuer_user_id)
);
-- at most one open code per issuer, even under concurrent issue calls
create unique index uq_qr_shares_one_open_per_issuer on public.qr_shares (issuer_user_id) where revoked_at is null and redeemed_at is null;
create index idx_qr_shares_issuer_created on public.qr_shares (issuer_user_id, created_at desc);

-- Kapcsolatkereső: A asks, B accepts, and only the acceptance writes the two contact rows.
create table public.connection_requests (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references public.profiles (id) on delete cascade,
  recipient_id  uuid not null references public.profiles (id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  constraint chk_connection_not_self check (requester_id <> recipient_id)
);
create unique index connection_requests_pending_uq on public.connection_requests (requester_id, recipient_id) where status = 'pending';
create index idx_connection_requests_recipient_pending on public.connection_requests (recipient_id, created_at desc) where status = 'pending';

-- Hálakártyák. client_op_id makes a retried send idempotent; seen_at clears the card from the bell.
create table public.gratitude_cards (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null references public.profiles (id) on delete cascade,
  recipient_id  uuid not null references public.profiles (id) on delete cascade,
  message       text not null,
  value_points  smallint not null check (value_points between 1 and 5),
  client_op_id  text,
  seen_at       timestamptz,
  created_at    timestamptz not null default now(),
  constraint chk_card_not_self check (sender_id <> recipient_id)
);
create index idx_cards_sender on public.gratitude_cards (sender_id, created_at desc);
create index idx_cards_recipient on public.gratitude_cards (recipient_id, created_at desc);
create index idx_cards_unseen on public.gratitude_cards (recipient_id) where seen_at is null;
create unique index gratitude_cards_client_op_uq on public.gratitude_cards (sender_id, client_op_id) where client_op_id is not null;

-- Weights of the KETI (gratitude) index.
create table public.keti_components (
  name    text primary key,   -- kapott_kartyak_szama | kapott_kartyak_erteke | adott_kartyak_szama
  active  boolean not null default true,
  weight  numeric(8, 4) not null default 0
);
insert into public.keti_components (name, weight) values
  ('kapott_kartyak_szama', 40), ('kapott_kartyak_erteke', 40), ('adott_kartyak_szama', 20);

-- Direct messages between mutual contacts: text and/or one image; unsent messages stay as a placeholder row.
create table public.messages (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null references public.profiles (id) on delete cascade,
  recipient_id  uuid not null references public.profiles (id) on delete cascade,
  body          text,
  image_key     text,          -- path in the private `message-images` storage bucket
  client_op_id  text,
  created_at    timestamptz not null default now(),
  read_at       timestamptz,
  edited_at     timestamptz,
  deleted_at    timestamptz,
  constraint chk_messages_not_self check (sender_id <> recipient_id),
  constraint chk_messages_content check (deleted_at is not null or body is not null or image_key is not null)
);
create index idx_messages_pair on public.messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
create index idx_messages_unread on public.messages (recipient_id, sender_id) where read_at is null;
create unique index messages_client_op_uq on public.messages (sender_id, client_op_id) where client_op_id is not null;
create index idx_messages_image on public.messages (image_key) where image_key is not null;

-- Club calendar: events are managed on the admin page, with the attached members.
create table public.events (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  location     text,
  starts_at    timestamptz not null,
  ends_at      timestamptz,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  modified_at  timestamptz not null default now(),
  constraint chk_events_range check (ends_at is null or ends_at >= starts_at)
);
create index idx_events_starts on public.events (starts_at);

create table public.event_attendees (
  event_id    uuid not null references public.events (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index idx_event_attendees_user on public.event_attendees (user_id);

-- ---------------------------------------------------------------------
-- 2. Row Level Security: everything is closed; the functions below are the API.
-- ---------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.allowed_members     enable row level security;
alter table public.contacts            enable row level security;
alter table public.qr_shares           enable row level security;
alter table public.connection_requests enable row level security;
alter table public.gratitude_cards     enable row level security;
alter table public.keti_components     enable row level security;
alter table public.messages            enable row level security;
alter table public.events              enable row level security;
alter table public.event_attendees     enable row level security;

-- the one direct read that is always safe: a member's own profile row
create policy "own profile is readable" on public.profiles for select to authenticated using (id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 3. Private helpers
-- ---------------------------------------------------------------------
create function private.touch() returns trigger language plpgsql as $$
begin new.modified_at := now(); return new; end $$;
create trigger trg_profiles_modified before update on public.profiles for each row execute function private.touch();
create trigger trg_events_modified before update on public.events for each row execute function private.touch();

/** Stops the request with a message for the user. The client reads: message, code (detail), status (hint). */
create function private.fail(p_code text, p_message text, p_status int default 400) returns void language plpgsql as $$
begin raise exception using message = p_message, detail = p_code, hint = p_status::text; end $$;

/** The signed-in member; 401 when nobody is signed in or the account was deleted. */
create function private.me() returns public.profiles language plpgsql stable set search_path = public as $$
declare p public.profiles;
begin
  select * into p from profiles where id = auth.uid() and deleted_at is null;
  if p.id is null then perform private.fail('UNAUTHORIZED', 'Jelentkezz be.', 401); end if;
  return p;
end $$;

/** Card features (profile edit, QR, contacts, messages...) need a confirmed e-mail address. */
create function private.verified_me() returns public.profiles language plpgsql stable set search_path = public as $$
declare p public.profiles := private.me();
begin
  if p.email_verified_at is null then perform private.fail('EMAIL_NOT_VERIFIED', 'Erősítsd meg az e-mail címedet a folytatáshoz.', 403); end if;
  return p;
end $$;

create function private.admin_me() returns public.profiles language plpgsql stable set search_path = public as $$
declare p public.profiles := private.me();
begin
  if p.role <> 'ADMIN' then perform private.fail('ADMIN_ONLY', 'Ehhez adminisztrátori jogosultság kell.', 403); end if;
  return p;
end $$;

/** 64 hex characters from two random UUIDs (gen_random_uuid uses the server's secure random source). */
create function private.new_token() returns text language sql as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;
create function private.hash(p text) returns text language sql immutable as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
/** "%text%" for ILIKE with the wildcards of the user's text escaped. */
create function private.like_pattern(q text) returns text language sql immutable as $$
  select '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%' $$;

-- Storage path of the profile photo (the client turns it into a URL); imported legacy photos are absolute URLs.
create function private.photo(p public.profiles) returns text language sql immutable as $$
  select coalesce(p.profile_image_key, p.profile_image_url) $$;

/** Badges on the card: tag "alapító" / "founder" -> founder crown, ZBC tier -> verified member check. */
create function private.badges(p public.profiles) returns jsonb language sql immutable as $$
  select to_jsonb(array_remove(array[
    case when exists (select 1 from unnest(p.tags) t where lower(btrim(t)) in ('alapító', 'alapito', 'founder')) then 'founder' end,
    case when p.membership_tier = 'ZBC' then 'member' end], null)) $$;

/** Contact exchange needs a filled-in card: name, company, title, phone, e-mail and a photo. */
create function private.is_complete(p public.profiles) returns boolean language sql immutable as $$
  select coalesce(btrim(p.full_name), '') <> '' and coalesce(btrim(p.company_name), '') <> '' and coalesce(btrim(p.job_title), '') <> ''
     and coalesce(btrim(p.phone), '') <> '' and coalesce(btrim(p.contact_email), '') <> ''
     and (p.profile_image_key is not null or coalesce(p.profile_image_url, '') <> '') $$;

create function private.require_complete(p public.profiles) returns void language plpgsql as $$
begin
  if not private.is_complete(p) then
    perform private.fail('PROFILE_INCOMPLETE', 'A névjegycseréhez töltsd ki a profilodat: teljes név, cégnév, titulus, telefonszám, e-mail cím és profilkép.');
  end if;
end $$;

/** What the owner sees and edits. */
create function private.own_profile(p public.profiles) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', p.id, 'email', p.email, 'role', p.role, 'isAdmin', p.role = 'ADMIN', 'emailVerified', p.email_verified_at is not null,
    'passwordChanged', true, 'membershipTier', p.membership_tier, 'tags', to_jsonb(p.tags), 'badges', private.badges(p),
    'fullName', p.full_name, 'firstName', p.first_name, 'companyName', p.company_name, 'bio', p.bio, 'photoUrl', private.photo(p),
    'contactEmail', p.contact_email, 'phone', p.phone, 'showContactEmail', p.show_contact_email, 'showPhone', p.show_phone,
    'cardBackgroundPreset', p.card_background_preset, 'cardBackgroundUrl', p.card_background_key,
    'jobTitle', p.job_title, 'mainSpecialization', p.main_specialization, 'website', p.website, 'linkedin', p.linkedin,
    'profileComplete', private.is_complete(p),
    'ketiScore', p.keti_score, 'ketiGivenCards', p.keti_given_cards, 'ketiReceivedCards', p.keti_received_cards, 'ketiReceivedValue', p.keti_received_value) $$;

/** The business card as other members see it: the single place that applies the visibility switches.
 *  include_contact = false for previews before an exchange is approved. */
create function private.card(p public.profiles, include_contact boolean) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', p.id, 'fullName', p.full_name, 'companyName', nullif(p.company_name, ''), 'jobTitle', nullif(p.job_title, ''), 'bio', nullif(p.bio, ''),
    'photoUrl', private.photo(p), 'tier', p.membership_tier, 'badges', private.badges(p),
    'backgroundPreset', p.card_background_preset, 'backgroundUrl', p.card_background_key,
    'contactEmail', case when include_contact and p.show_contact_email then nullif(p.contact_email, '') end,
    'phone', case when include_contact and p.show_phone then nullif(p.phone, '') end) $$;

/** Member directory entry (search, leaderboards): public fields only. */
create function private.member_summary(p public.profiles) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', p.id, 'fullName', p.full_name, 'companyName', p.company_name, 'jobTitle', p.job_title, 'mainSpecialization', p.main_specialization,
    'photoUrl', private.photo(p), 'tier', p.membership_tier, 'ketiScore', p.keti_score, 'ketiGivenCards', p.keti_given_cards,
    'ketiReceivedCards', p.keti_received_cards, 'ketiReceivedValue', p.keti_received_value) $$;

/** Name, company, photo, tier: the other side of a card or a conversation. */
create function private.party(p public.profiles) returns jsonb language sql stable as $$
  select jsonb_build_object('id', p.id, 'fullName', p.full_name, 'companyName', nullif(p.company_name, ''), 'photoUrl', private.photo(p),
                            'tier', p.membership_tier, 'deleted', p.deleted_at is not null) $$;

create function private.admin_row(p public.profiles) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', p.id, 'email', p.email, 'role', p.role, 'membershipTier', p.membership_tier, 'tags', to_jsonb(p.tags),
    'appBaseUntil', p.app_base_until, 'entitlements', to_jsonb(p.entitlements), 'emailVerified', p.email_verified_at is not null,
    'fullName', p.full_name, 'companyName', p.company_name, 'photoUrl', private.photo(p),
    'deleted', p.deleted_at is not null, 'createdAt', p.created_at, 'modifiedAt', p.modified_at) $$;

/** Puts two members into each other's collection. Idempotent; fixed order so two exchanges of a pair cannot deadlock. */
create function private.connect(a uuid, b uuid) returns void language sql set search_path = public as $$
  insert into contacts (owner_user_id, contact_user_id)
  select x.o, x.c from (values (a, b), (b, a)) as x(o, c) order by x.o
  on conflict do nothing $$;

create function private.mutual(a uuid, b uuid) returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from contacts x join contacts y on y.owner_user_id = x.contact_user_id and y.contact_user_id = x.owner_user_id
                  where x.owner_user_id = a and x.contact_user_id = b) $$;

-- --- home catalog access (twin of src/lib/accessRules.ts; keep the two in sync) ---
create function private.service_ids() returns text[] language sql immutable as $$
  select array['kapcsolatkereso', 'kedvezmenyek', 'podcast-studio', 'targyalo', 'mszl', 'matcha', 'mentorprogram', 'tudastar', 'sos-help'] $$;
create function private.module_ids() returns text[] language sql immutable as $$
  select array['alapcsomag', 'grow', 'focus', 'balance', 'base', 'flow', 'men', 'women', 'adventures'] $$;
/** Keys an admin can grant: the services outside the app base subscription and every module. */
create function private.entitlement_keys() returns text[] language sql immutable as $$
  select array(select 'service:' || s from unnest((private.service_ids())[6:9]) s) || array(select 'module:' || m from unnest(private.module_ids()) m) $$;

/** Three separate concepts: the contact finder is free, the first five services come with the app base
 *  subscription, everything else needs its own entitlement key. The membership tier grants nothing here. */
create function private.resolve_access(p public.profiles) returns jsonb language plpgsql stable as $$
declare
  services text[] := private.service_ids();
  app_base boolean := p.app_base_until is not null and p.app_base_until > now();
  ok       constant jsonb := '{"status": "available"}';
  d        jsonb := '{}';
  k        text;
begin
  for i in 1 .. array_length(services, 1) loop
    k := 'service:' || services[i];
    d := d || jsonb_build_object(k, case
      when i = 1 then ok
      when i <= 5 then case when app_base then ok
                            else jsonb_build_object('status', 'locked', 'reason', case when p.app_base_until is null then 'missing_subscription' else 'expired' end) end
      when k = any (p.entitlements) then ok
      else '{"status": "locked", "reason": "missing_subscription"}'::jsonb end);
  end loop;
  foreach k in array private.module_ids() loop
    k := 'module:' || k;
    d := d || jsonb_build_object(k, case when k = any (p.entitlements) then ok else '{"status": "locked", "reason": "missing_membership"}'::jsonb end);
  end loop;
  return jsonb_build_object('userId', p.id, 'evaluatedAt', now(), 'decisions', d, 'canPurchaseMatcha', app_base,
                            'canRegisterForMatchaEvent', 'service:matcha' = any (p.entitlements) or 'module:grow' = any (p.entitlements));
end $$;

-- --- KETI: every score depends on the club totals, so each card recalculates everyone (the club is small) ---
--   score = received_cards / all_cards * w1 * N  +  received_value / all_value * w2 * N  +  given_cards / all_cards * w3 * N
create function private.recalculate_all_keti() returns trigger language plpgsql set search_path = public as $$
declare
  total_cards numeric; total_value numeric; n numeric;
  w_received numeric; w_value numeric; w_given numeric;
begin
  select count(*), coalesce(sum(value_points), 0) into total_cards, total_value from gratitude_cards;
  select count(*) into n from profiles where deleted_at is null;
  select coalesce(max(weight) filter (where name = 'kapott_kartyak_szama'), 0), coalesce(max(weight) filter (where name = 'kapott_kartyak_erteke'), 0),
         coalesce(max(weight) filter (where name = 'adott_kartyak_szama'), 0)
    into w_received, w_value, w_given from keti_components where active;
  update profiles p set
    keti_received_cards = s.received, keti_received_value = s.received_value, keti_given_cards = s.given,
    keti_score = round(case when total_cards > 0 then (s.received / total_cards) * w_received * n + (s.given / total_cards) * w_given * n else 0 end
                     + case when total_value > 0 then (s.received_value / total_value) * w_value * n else 0 end, 4)
  from (select u.id,
               (select count(*) from gratitude_cards c where c.recipient_id = u.id)::numeric as received,
               (select coalesce(sum(c.value_points), 0) from gratitude_cards c where c.recipient_id = u.id)::numeric as received_value,
               (select count(*) from gratitude_cards c where c.sender_id = u.id)::numeric as given
          from profiles u where u.deleted_at is null) s
  where p.id = s.id;
  return null;
end $$;
create trigger trg_gratitude_cards_keti after insert or delete on public.gratitude_cards
  for each statement execute function private.recalculate_all_keti();

create function private.top_members(p_metric text, p_n int) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(private.member_summary(t.u) order by t.m desc, t.full_name), '[]'::jsonb)
    from (select u, u.full_name,
                 case p_metric when 'given' then u.keti_given_cards when 'received' then u.keti_received_cards
                               when 'value' then u.keti_received_value else u.keti_score end as m
            from profiles u where u.deleted_at is null order by m desc, u.full_name limit p_n) t $$;

-- --- QR ---
/** State of a share as the scanner sees it. */
create function private.qr_status(s public.qr_shares, me uuid) returns text language sql stable as $$
  select case
    when s.id is null then 'invalid'
    when s.redeemed_at is not null then case when s.redeemed_by_user_id = me then 'already_redeemed' else 'used' end
    when s.declined_at is not null then case when s.requested_by_user_id = me then 'declined' else 'revoked' end
    when s.revoked_at is not null then 'revoked'
    when s.issuer_user_id = me then 'self'
    when s.expires_at <= now() then 'expired'
    when s.requested_by_user_id is not null then case when s.requested_by_user_id = me then 'pending_approval' else 'used' end
    else 'ok' end $$;

create function private.qr_message(status text) returns text language sql immutable as $$
  select case status
    when 'invalid' then 'Ez a QR-kód érvénytelen.'
    when 'expired' then 'Ez a QR-kód lejárt. Kérj újat a másik féltől.'
    when 'revoked' then 'Ezt a QR-kódot visszavonták. Kérj újat a másik féltől.'
    when 'used' then 'Ezt a QR-kódot már más használja. Kérj újat a másik féltől.'
    when 'self' then 'A saját QR-kódodat nem válthatod be.'
    when 'pending_approval' then 'A kérésed elküldve. Várj, amíg a másik fél elfogadja a cserét.'
    when 'declined' then 'A másik fél elutasította a cserét.'
    when 'already_redeemed' then 'Ezt a névjegyet már elmentetted.' end $$;

-- --- messages and events as JSON ---
create function private.message_json(m public.messages) returns jsonb language sql immutable as $$
  select jsonb_build_object('id', m.id, 'senderId', m.sender_id, 'recipientId', m.recipient_id,
    'body', case when m.deleted_at is null then m.body end,
    'imageUrl', case when m.deleted_at is null then m.image_key end,   -- storage path; the client signs it
    'createdAt', m.created_at, 'readAt', m.read_at, 'editedAt', m.edited_at, 'deletedAt', m.deleted_at) $$;

/** p_me null = admin list (no "attending" flag). */
create function private.event_json(e public.events, p_me uuid) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'description', e.description, 'location', e.location, 'startsAt', e.starts_at, 'endsAt', e.ends_at,
    'attendees', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'fullName', u.full_name, 'companyName', u.company_name, 'photoUrl', private.photo(u)) order by u.full_name)
                             from event_attendees a join profiles u on u.id = a.user_id where a.event_id = e.id and u.deleted_at is null), '[]'::jsonb))
      || case when p_me is null then '{}'::jsonb
              else jsonb_build_object('attending', exists (select 1 from event_attendees a where a.event_id = e.id and a.user_id = p_me)) end $$;

/** Reads one optional text field of a JSON patch: absent = keep the current value, '' or null = clear it. */
create function private.patch_text(p jsonb, k text, cur text, max int) returns text language plpgsql as $$
declare v text;
begin
  if not p ? k then return cur; end if;
  v := nullif(btrim(p ->> k), '');
  if char_length(v) > max then perform private.fail('VALIDATION', 'Túl hosszú szöveg.'); end if;
  return v;
end $$;

create function private.rate_limited() returns void language plpgsql as $$
begin perform private.fail('RATE_LIMITED', 'Túl sok próbálkozás. Várj egy percet, majd próbáld újra.', 429); end $$;

-- ---------------------------------------------------------------------
-- 4. Auth -> profile
-- ---------------------------------------------------------------------
/** Every new auth user gets a profile. A whitelisted e-mail brings its name and is marked as used. */
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare a public.allowed_members;
begin
  select * into a from allowed_members where email = lower(new.email) and not used for update;
  insert into profiles (id, email, full_name, email_verified_at) values (new.id, lower(new.email), a.full_name, new.email_confirmed_at);
  if a.id is not null then update allowed_members set used = true, used_by = new.id where id = a.id; end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

/** Keeps the confirmed flag and the login e-mail of the profile in step with Supabase Auth. */
create function public.handle_user_updated() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update profiles set email_verified_at = new.email_confirmed_at, email = lower(new.email) where id = new.id and deleted_at is null;
  return new;
end $$;
create trigger on_auth_user_updated after update of email, email_confirmed_at on auth.users for each row execute function public.handle_user_updated();

-- ---------------------------------------------------------------------
-- 5. The API: functions the app calls with supabase.rpc(...)
-- ---------------------------------------------------------------------

/** First login of a whitelisted member: is this address on the list? (callable signed out) */
create function public.allowed_member_status(p_email text) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select case when a.used or exists (select 1 from profiles p where p.email = a.email) then 'used' else 'ok' end
                     from allowed_members a where a.email = lower(btrim(p_email))), 'not_allowed') $$;

-- ===== own profile =====
create function public.me() returns jsonb language sql stable security definer set search_path = public as $$
  select private.own_profile(private.me()) $$;

/** Profile edit. Only the listed fields can be written: role, tier, e-mail and id never. */
create function public.update_me(p_patch jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me public.profiles := private.verified_me();
  k  text;
  v  text;
begin
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('fullName', 'firstName', 'companyName', 'jobTitle', 'bio', 'contactEmail', 'phone', 'showContactEmail', 'showPhone', 'website', 'linkedin', 'cardBackgroundPreset') then
      perform private.fail('VALIDATION', 'Hibás adat.');
    end if;
  end loop;
  if p_patch ? 'fullName' then
    v := btrim(coalesce(p_patch ->> 'fullName', ''));
    if v = '' then perform private.fail('VALIDATION', 'A teljes név kötelező.'); end if;
    if char_length(v) > 120 then perform private.fail('VALIDATION', 'Túl hosszú szöveg.'); end if;
    me.full_name := v;
  end if;
  me.first_name   := private.patch_text(p_patch, 'firstName', me.first_name, 60);
  me.company_name := private.patch_text(p_patch, 'companyName', me.company_name, 120);
  me.job_title    := private.patch_text(p_patch, 'jobTitle', me.job_title, 120);
  me.bio          := private.patch_text(p_patch, 'bio', me.bio, 300);
  me.website      := private.patch_text(p_patch, 'website', me.website, 200);
  me.linkedin     := private.patch_text(p_patch, 'linkedin', me.linkedin, 200);
  me.contact_email := lower(private.patch_text(p_patch, 'contactEmail', me.contact_email, 254));
  if me.contact_email is not null and me.contact_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform private.fail('VALIDATION', 'Hibás kapcsolati e-mail cím.'); end if;
  me.phone := private.patch_text(p_patch, 'phone', me.phone, 30);
  if me.phone is not null and me.phone !~ '^\+?[0-9 ()./-]{5,30}$' then perform private.fail('VALIDATION', 'Hibás telefonszám.'); end if;
  if p_patch ? 'showContactEmail' then
    if jsonb_typeof(p_patch -> 'showContactEmail') <> 'boolean' then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
    me.show_contact_email := (p_patch ->> 'showContactEmail')::boolean;
  end if;
  if p_patch ? 'showPhone' then
    if jsonb_typeof(p_patch -> 'showPhone') <> 'boolean' then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
    me.show_phone := (p_patch ->> 'showPhone')::boolean;
  end if;
  if p_patch ? 'cardBackgroundPreset' then
    v := p_patch ->> 'cardBackgroundPreset';   -- null = the tier's default
    if v is not null and v not in ('navy', 'ocean', 'forest', 'plum', 'graphite', 'sand', 'gold') then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
    me.card_background_preset := v;
  end if;
  update profiles set full_name = me.full_name, first_name = me.first_name, company_name = me.company_name, job_title = me.job_title, bio = me.bio,
                      website = me.website, linkedin = me.linkedin, contact_email = me.contact_email, phone = me.phone,
                      show_contact_email = me.show_contact_email, show_phone = me.show_phone, card_background_preset = me.card_background_preset
   where id = me.id returning * into me;
  return private.own_profile(me);
end $$;

/** After the browser uploaded "<my id>/photo-<uuid>.<ext>" into the `avatars` bucket; null removes the photo. */
create function public.set_photo(p_key text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  if p_key is not null and p_key !~ ('^' || me.id || '/photo-[0-9a-f-]{36}\.(jpg|png|webp)$') then perform private.fail('BAD_KEY', 'Hibás fájl.'); end if;
  update profiles set profile_image_key = p_key, profile_image_url = null where id = me.id returning * into me;
  return private.own_profile(me);
end $$;

/** Custom card background ("<my id>/bg-<uuid>.<ext>"); an upload clears the preset, null removes the image. */
create function public.set_card_background(p_key text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  if p_key is not null and p_key !~ ('^' || me.id || '/bg-[0-9a-f-]{36}\.(jpg|png|webp)$') then perform private.fail('BAD_KEY', 'Hibás fájl.'); end if;
  update profiles set card_background_key = p_key, card_background_preset = case when p_key is null then card_background_preset end where id = me.id returning * into me;
  return private.own_profile(me);
end $$;

/** "Így látják a névjegyed": exactly the filter other members get. */
create function public.my_card() returns jsonb language sql stable security definer set search_path = public as $$
  select private.card(private.me(), true) $$;

/** In-app account deletion (GDPR): the profile is anonymised, contacts dropped, the login disabled. */
create function public.delete_account(p_password text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  me     public.profiles := private.me();
  v_hash text;
  v_mail text := 'deleted-' || me.id || '@deleted.invalid';
begin
  select encrypted_password into v_hash from auth.users where id = me.id;
  if v_hash is null or crypt(p_password, v_hash) <> v_hash then perform private.fail('WRONG_PASSWORD', 'A jelszó nem megfelelő.'); end if;
  delete from contacts where owner_user_id = me.id or contact_user_id = me.id;
  update qr_shares set revoked_at = now() where (issuer_user_id = me.id or requested_by_user_id = me.id) and revoked_at is null and redeemed_at is null;
  -- open connection requests die with the account, so nobody can accept into a deleted member later
  update connection_requests set status = 'declined', responded_at = now() where status = 'pending' and (requester_id = me.id or recipient_id = me.id);
  delete from event_attendees where user_id = me.id;
  update profiles set email = v_mail, full_name = 'Törölt tag', first_name = null, company_name = null, job_title = null, main_specialization = null,
                      bio = null, phone = null, contact_email = null, website = null, linkedin = null, show_contact_email = false, show_phone = false,
                      profile_image_key = null, profile_image_url = null, card_background_key = null, card_background_preset = null,
                      tags = '{}', entitlements = '{}', app_base_until = null, calendar_token = null, role = 'USER', deleted_at = now()
   where id = me.id;
  -- the login itself: no password, no identity, no session, banned; the row stays because the profile points at it
  delete from auth.identities where user_id = me.id;
  delete from auth.sessions where user_id = me.id;
  update auth.users set email = v_mail, encrypted_password = null, banned_until = 'infinity', raw_user_meta_data = '{}'::jsonb where id = me.id;
  return jsonb_build_object('ok', true);
end $$;

-- ===== QR exchange =====
/** A: create a code. Any earlier open code (even one with a pending request) is revoked. */
create function public.qr_issue() returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me        public.profiles := private.verified_me();
  v_token   text := private.new_token();
  v_expires timestamptz;
begin
  perform private.require_complete(me);
  for attempt in 1 .. 2 loop
    begin
      update qr_shares set revoked_at = now() where issuer_user_id = me.id and revoked_at is null and redeemed_at is null and declined_at is null;
      insert into qr_shares (token_hash, issuer_user_id, expires_at) values (private.hash(v_token), me.id, now() + interval '10 minutes') returning expires_at into v_expires;
      return jsonb_build_object('token', v_token, 'expiresAt', v_expires, 'ttlMinutes', 10);
    exception when unique_violation then
      if attempt = 2 then perform private.fail('QR_ISSUE_FAILED', 'Nem sikerült QR-kódot létrehozni.', 500); end if;   -- two tabs issuing at once
    end;
  end loop;
end $$;

/** A: revoke the open code. */
create function public.qr_revoke() returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  update qr_shares set revoked_at = now() where issuer_user_id = me.id and revoked_at is null and redeemed_at is null and declined_at is null;
  return jsonb_build_object('ok', true);
end $$;

/** A: state of my current code: none | open | expired | requested (requester's card, no contact data) | redeemed. */
create function public.qr_mine() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me public.profiles := private.verified_me();
  s  public.qr_shares;
  b  public.profiles;
begin
  select * into s from qr_shares where issuer_user_id = me.id and revoked_at is null and declined_at is null order by created_at desc limit 1;
  if s.id is null then return jsonb_build_object('status', 'none'); end if;
  if s.redeemed_at is not null then
    select * into b from profiles where id = s.redeemed_by_user_id;
    -- only a redemption of the last minute is reported, so a stale success is not shown forever
    if b.id is null or s.redeemed_at < now() - interval '60 seconds' then return jsonb_build_object('status', 'none'); end if;
    return jsonb_build_object('status', 'redeemed', 'contact', private.card(b, true), 'redeemedAt', s.redeemed_at);
  end if;
  if s.expires_at <= now() then return jsonb_build_object('status', 'expired', 'expiresAt', s.expires_at); end if;
  if s.requested_by_user_id is not null then
    select * into b from profiles where id = s.requested_by_user_id;
    return jsonb_build_object('status', 'requested', 'expiresAt', s.expires_at, 'requestedAt', s.requested_at,
                              'requester', case when b.id is not null then private.card(b, false) end);
  end if;
  return jsonb_build_object('status', 'open', 'expiresAt', s.expires_at);
end $$;

/** A: approve the pending request. One transaction: lock, validate, write both contact rows, mark redeemed. */
create function public.qr_approve() returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me public.profiles := private.verified_me();
  s  public.qr_shares;
  b  public.profiles;
begin
  select * into s from qr_shares where issuer_user_id = me.id and revoked_at is null and redeemed_at is null and declined_at is null
   order by created_at desc limit 1 for update;
  if s.id is null or s.requested_by_user_id is null then perform private.fail('QR_NO_REQUEST', 'Nincs függő cserekérés.', 409); end if;
  if s.expires_at <= now() then perform private.fail('QR_EXPIRED', private.qr_message('expired'), 409); end if;
  select * into b from profiles where id = s.requested_by_user_id and deleted_at is null;
  if b.id is null then perform private.fail('QR_REQUESTER_GONE', 'A kérő időközben törölte a fiókját.', 409); end if;
  perform private.connect(me.id, b.id);
  update qr_shares set redeemed_at = now(), redeemed_by_user_id = b.id where id = s.id;
  return jsonb_build_object('status', 'ok', 'contact', private.card(b, true));
end $$;

/** A: decline the pending request. The code is closed; A can issue a new one. */
create function public.qr_decline() returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  -- declined_at keeps the reason for the requester; revoked_at closes the code for the one-open-code index
  update qr_shares set declined_at = now(), revoked_at = now()
   where issuer_user_id = me.id and requested_by_user_id is not null and revoked_at is null and redeemed_at is null and declined_at is null;
  return jsonb_build_object('ok', true);
end $$;

/** B: read-only preview: A's name / company / photo and what B would share. Contact data only after approval. */
create function public.qr_preview(p_token text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me       public.profiles := private.verified_me();
  s        public.qr_shares;
  issuer   public.profiles;
  v_status text;
begin
  if p_token !~ '^[A-Za-z0-9_-]{20,100}$' then perform private.fail('VALIDATION', 'Hibás kód.'); end if;
  select * into s from qr_shares where token_hash = private.hash(p_token);
  v_status := private.qr_status(s, me.id);
  if s.id is not null then select * into issuer from profiles where id = s.issuer_user_id; end if;
  return jsonb_build_object(
    'status', v_status, 'message', private.qr_message(v_status), 'expiresAt', s.expires_at,
    'issuer', case when issuer.id is not null and v_status in ('ok', 'self', 'pending_approval', 'declined', 'already_redeemed')
                   then private.card(issuer, v_status = 'already_redeemed') end,
    'me', private.card(me, true), 'profileComplete', private.is_complete(me));
end $$;

/** B: request the exchange. Locks the code to B until A approves or declines. Idempotent for the same B. */
create function public.qr_request(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me       public.profiles := private.verified_me();
  s        public.qr_shares;
  v_status text;
begin
  if p_token !~ '^[A-Za-z0-9_-]{20,100}$' then perform private.fail('VALIDATION', 'Hibás kód.'); end if;
  perform private.require_complete(me);
  select * into s from qr_shares where token_hash = private.hash(p_token) for update;
  v_status := private.qr_status(s, me.id);
  if v_status = 'ok' then
    update qr_shares set requested_at = now(), requested_by_user_id = me.id where id = s.id;
    v_status := 'pending_approval';
  elsif v_status not in ('pending_approval', 'already_redeemed') then
    perform private.fail('QR_' || upper(v_status), private.qr_message(v_status), 409);
  end if;
  return jsonb_build_object('status', v_status, 'message', private.qr_message(v_status));
end $$;

-- ===== contacts ("Névjegyeim") =====
/** My collection, newest first; search by name or company; keyset paging (cursor = "added_at|id" of the last row). */
create function public.list_contacts(p_q text default '', p_limit int default 50, p_cursor text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me      public.profiles := private.verified_me();
  v_q     text := btrim(coalesce(p_q, ''));
  v_like  text := private.like_pattern(v_q);
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  c_at    timestamptz;
  c_id    uuid;
  result  jsonb;
begin
  if p_cursor is not null then
    begin c_at := split_part(p_cursor, '|', 1)::timestamptz; c_id := split_part(p_cursor, '|', 2)::uuid;
    exception when others then c_at := null; end;   -- a broken cursor starts from the top
  end if;
  with page as (
    select u, c.created_at as added_at, row_number() over (order by c.created_at desc, c.contact_user_id desc) as rn
      from contacts c join profiles u on u.id = c.contact_user_id
     where c.owner_user_id = me.id
       and (v_q = '' or u.full_name ilike v_like or u.company_name ilike v_like)
       and (c_at is null or (c.created_at, c.contact_user_id) < (c_at, c_id))
     order by c.created_at desc, c.contact_user_id desc limit v_limit + 1)
  select jsonb_build_object(
           'items', coalesce(jsonb_agg(jsonb_build_object('id', (u).id, 'fullName', (u).full_name, 'companyName', nullif((u).company_name, ''), 'photoUrl', private.photo(u),
                                                          'tier', (u).membership_tier, 'badges', private.badges(u), 'addedAt', added_at) order by rn) filter (where rn <= v_limit), '[]'::jsonb),
           'nextCursor', case when count(*) > v_limit then max(added_at::text || '|' || (u).id) filter (where rn = v_limit) end)
    into result from page;
  return result;
end $$;

/** Only the caller's own contact row opens a card. */
create function public.get_contact(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me     public.profiles := private.verified_me();
  result jsonb;
begin
  select private.card(u, true) || jsonb_build_object('addedAt', c.created_at) into result
    from contacts c join profiles u on u.id = c.contact_user_id where c.owner_user_id = me.id and c.contact_user_id = p_id;
  if result is null then perform private.fail('NOT_FOUND', 'Ez a névjegy nincs a gyűjteményedben.', 404); end if;
  return result;
end $$;

create function public.remove_contact(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  delete from contacts where owner_user_id = me.id and contact_user_id = p_id;
  if not found then perform private.fail('NOT_FOUND', 'Ez a névjegy nincs a gyűjteményedben.', 404); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ===== gratitude cards and statistics =====
/** Member search for the gratitude card recipient. */
create function public.search_members(p_q text default '') returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me     public.profiles := private.verified_me();
  v_q    text := btrim(coalesce(p_q, ''));
  result jsonb;
begin
  select coalesce(jsonb_agg(private.member_summary(t.u) order by t.full_name), '[]'::jsonb) into result
    from (select u, u.full_name from profiles u
           where u.id <> me.id and u.deleted_at is null and u.email_verified_at is not null and (v_q = '' or u.full_name ilike private.like_pattern(v_q))
           order by u.full_name limit 50) t;
  return result;
end $$;

/** p_op_id: client-generated id; a retried send returns the card stored the first time. */
create function public.send_card(p_recipient uuid, p_points int, p_message text, p_op_id text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me    public.profiles := private.verified_me();
  v_msg text := btrim(coalesce(p_message, ''));
  c     public.gratitude_cards;
begin
  if p_points is null or p_points not between 1 and 5 or v_msg = '' or char_length(v_msg) > 2000 or char_length(p_op_id) not between 8 and 64 then
    perform private.fail('VALIDATION', 'Hibás adat.');
  end if;
  if p_recipient = me.id then perform private.fail('SELF_CARD', 'Magadnak nem küldhetsz hálakártyát.'); end if;
  if not exists (select 1 from profiles where id = p_recipient and deleted_at is null) then perform private.fail('NOT_FOUND', 'Ez a tag nem található.', 404); end if;
  select * into c from gratitude_cards where sender_id = me.id and client_op_id = p_op_id;
  if c.id is null then
    -- every card recalculates the whole club's KETI: ten a minute is plenty
    if (select count(*) from gratitude_cards where sender_id = me.id and created_at > now() - interval '1 minute') >= 10 then perform private.rate_limited(); end if;
    insert into gratitude_cards (sender_id, recipient_id, message, value_points, client_op_id) values (me.id, p_recipient, v_msg, p_points, p_op_id) returning * into c;
  end if;
  return jsonb_build_object('id', c.id, 'senderId', c.sender_id, 'recipientId', c.recipient_id, 'message', c.message, 'valuePoints', c.value_points, 'createdAt', c.created_at);
end $$;

/** My cards, newest first: p_box = received | sent; keyset paging (cursor = "created_at|id"). */
create function public.my_cards(p_box text default 'received', p_limit int default 30, p_cursor text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me      public.profiles := private.verified_me();
  v_limit int := least(greatest(coalesce(p_limit, 30), 1), 100);
  c_at    timestamptz;
  c_id    uuid;
  result  jsonb;
begin
  if p_box not in ('received', 'sent') then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
  if p_cursor is not null then
    begin c_at := split_part(p_cursor, '|', 1)::timestamptz; c_id := split_part(p_cursor, '|', 2)::uuid;
    exception when others then c_at := null; end;
  end if;
  with page as (
    select c.*, s as sender, r as recipient, row_number() over (order by c.created_at desc, c.id desc) as rn
      from gratitude_cards c join profiles s on s.id = c.sender_id join profiles r on r.id = c.recipient_id
     where case when p_box = 'received' then c.recipient_id else c.sender_id end = me.id
       and (c_at is null or (c.created_at, c.id) < (c_at, c_id))
     order by c.created_at desc, c.id desc limit v_limit + 1)
  select jsonb_build_object(
           'items', coalesce(jsonb_agg(jsonb_build_object('id', id, 'valuePoints', value_points, 'message', message, 'createdAt', created_at, 'seenAt', seen_at,
                                                          'sender', private.party(sender) - 'deleted', 'recipient', private.party(recipient) - 'deleted') order by rn) filter (where rn <= v_limit), '[]'::jsonb),
           'nextCursor', case when count(*) > v_limit then max(created_at::text || '|' || id) filter (where rn = v_limit) end)
    into result from page;
  return result;
end $$;

/** The recipient looked at their cards: they leave the bell. */
create function public.cards_seen() returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  update gratitude_cards set seen_at = now() where recipient_id = me.id and seen_at is null;
  return jsonb_build_object('ok', true);
end $$;

create function public.my_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  return jsonb_build_object(
    'me', private.member_summary(me) || jsonb_build_object('email', me.email),
    'memberCount', (select count(*) from profiles where deleted_at is null),
    'totalCards', (select count(*) from gratitude_cards),
    'totalCardValue', (select coalesce(sum(value_points), 0) from gratitude_cards),
    'givenCards', (select count(*) from gratitude_cards where sender_id = me.id),
    'givenValue', (select coalesce(sum(value_points), 0) from gratitude_cards where sender_id = me.id),
    'receivedCards', me.keti_received_cards, 'receivedValue', me.keti_received_value,
    'rank', 1 + (select count(*) from profiles where deleted_at is null and keti_score > me.keti_score),
    'topGiven', private.top_members('given', 3), 'topReceived', private.top_members('received', 3),
    'topReceivedValue', private.top_members('value', 3), 'topKeti', private.top_members('keti', 3));
end $$;

-- ===== home catalog =====
/** Greeting name + the server-resolved access snapshot. The client only renders these decisions. */
create function public.home() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.me();
begin
  return jsonb_build_object('firstName', me.first_name, 'access', private.resolve_access(me));
end $$;

/** Gate of a service / module page: 404 unknown, 403 locked. */
create function public.feature(p_kind text, p_id text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me    public.profiles := private.me();
  v_key text;
  snap  jsonb;
begin
  if p_kind = 'services' and p_id = any (private.service_ids()) then v_key := 'service:' || p_id;
  elsif p_kind = 'modules' and p_id = any (private.module_ids()) then v_key := 'module:' || p_id;
  else perform private.fail('NOT_FOUND', 'Ez az oldal nem létezik.', 404);
  end if;
  snap := private.resolve_access(me);
  if snap -> 'decisions' -> v_key ->> 'status' <> 'available' then perform private.fail('ACCESS_DENIED', 'Ehhez a funkcióhoz nincs jogosultságod.', 403); end if;
  -- shortcut: no service has internal content yet; the gate answers with the decision only, add data here when a service lands
  return jsonb_build_object('key', v_key, 'status', 'available', 'evaluatedAt', snap -> 'evaluatedAt');
end $$;

/** Buying Matcha needs an active app base subscription; there is no payment integration yet. */
create function public.matcha_purchase() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  if me.app_base_until is null or me.app_base_until <= now() then
    perform private.fail('MATCHA_REQUIRES_APP_BASE', 'A Matcha-előfizetéshez aktív app-alapelőfizetés szükséges.', 403);
  end if;
  perform private.fail('PURCHASE_NOT_AVAILABLE', 'Az online csatlakozás még nem érhető el.', 501);
  return null;
end $$;

-- ===== Kapcsolatkereső =====
/** Directory search with my relation to each hit: none | contact | pending_out | pending_in. */
create function public.connection_search(p_q text default '') returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me     public.profiles := private.verified_me();
  v_q    text := btrim(coalesce(p_q, ''));
  v_like text := private.like_pattern(v_q);
  result jsonb;
begin
  select coalesce(jsonb_agg(private.member_summary(t.u) || jsonb_build_object(
           'relation', case when t.is_contact then 'contact' when t.out_id is not null then 'pending_out' when t.in_id is not null then 'pending_in' else 'none' end,
           'requestId', t.in_id) order by t.full_name), '[]'::jsonb) into result
    from (select u, u.full_name,
                 exists (select 1 from contacts c where c.owner_user_id = me.id and c.contact_user_id = u.id) as is_contact,
                 (select r.id from connection_requests r where r.requester_id = me.id and r.recipient_id = u.id and r.status = 'pending') as out_id,
                 (select r.id from connection_requests r where r.requester_id = u.id and r.recipient_id = me.id and r.status = 'pending') as in_id
            from profiles u
           where u.id <> me.id and u.deleted_at is null and u.email_verified_at is not null and u.full_name is not null
             and (v_q = '' or u.full_name ilike v_like or u.company_name ilike v_like)
           order by u.full_name limit 30) t;
  return result;
end $$;

/** Open requests: waiting for my answer (requester's card without contact data) and my own pending ones. */
create function public.connection_requests() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  return jsonb_build_object(
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'from', private.card(u, false), 'createdAt', r.created_at) order by r.created_at desc)
                            from connection_requests r join profiles u on u.id = r.requester_id
                           where r.recipient_id = me.id and r.status = 'pending' and u.deleted_at is null), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'to', private.member_summary(u), 'createdAt', r.created_at) order by r.created_at desc)
                            from connection_requests r join profiles u on u.id = r.recipient_id
                           where r.requester_id = me.id and r.status = 'pending' and u.deleted_at is null), '[]'::jsonb));
end $$;

/** Ask to connect. Idempotent; when the other side already asked me, that request is accepted instead. */
create function public.connection_request(p_recipient uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me     public.profiles := private.verified_me();
  other  public.profiles;
  theirs uuid;
  mine   uuid;
begin
  perform private.require_complete(me);
  if p_recipient = me.id then perform private.fail('SELF', 'Magaddal nem tudsz kapcsolódni.'); end if;
  select * into other from profiles where id = p_recipient and deleted_at is null and email_verified_at is not null;
  if other.id is null then perform private.fail('NOT_FOUND', 'Ez a tag nem található.', 404); end if;
  if exists (select 1 from contacts where owner_user_id = me.id and contact_user_id = other.id) then
    perform private.fail('ALREADY_CONTACT', 'Ez a tag már a gyűjteményedben van.', 409);
  end if;
  select id into theirs from connection_requests where requester_id = other.id and recipient_id = me.id and status = 'pending' for update;
  if theirs is not null then
    update connection_requests set status = 'accepted', responded_at = now() where id = theirs;
    perform private.connect(me.id, other.id);
    return jsonb_build_object('status', 'accepted', 'contact', private.card(other, true));
  end if;
  if (select count(*) from connection_requests where requester_id = me.id and created_at > now() - interval '1 minute') >= 30 then perform private.rate_limited(); end if;
  insert into connection_requests (requester_id, recipient_id) values (me.id, other.id)
    on conflict (requester_id, recipient_id) where status = 'pending' do update set requester_id = excluded.requester_id
    returning id into mine;
  return jsonb_build_object('status', 'pending', 'id', mine);
end $$;

/** Accept or decline a request addressed to me. Accepting needs a complete card, like the QR flow. */
create function public.connection_answer(p_id uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me  public.profiles := private.verified_me();
  r   public.connection_requests;
  who public.profiles;
begin
  if p_accept then perform private.require_complete(me); end if;
  select * into r from connection_requests where id = p_id and recipient_id = me.id for update;
  if r.id is null then perform private.fail('NOT_FOUND', 'Ez a kérés nem található.', 404); end if;
  if r.status <> 'pending' then perform private.fail('ALREADY_ANSWERED', 'Erre a kérésre már válaszoltál.', 409); end if;
  select * into who from profiles where id = r.requester_id and deleted_at is null;
  if who.id is null then
    update connection_requests set status = 'declined', responded_at = now() where id = r.id;
    return jsonb_build_object('status', 'declined');   -- the requester left the club in the meantime
  end if;
  update connection_requests set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = r.id;
  if not p_accept then return jsonb_build_object('status', 'declined'); end if;
  perform private.connect(me.id, who.id);
  -- a request of mine to the same member that raced with theirs is settled by this acceptance
  update connection_requests set status = 'accepted', responded_at = now() where requester_id = me.id and recipient_id = who.id and status = 'pending';
  return jsonb_build_object('status', 'accepted', 'contact', private.card(who, true));
end $$;

/** The bell: everything that waits for me. Unread messages (one item per sender), connection requests,
 *  a scanner waiting on my open QR code, gratitude cards I have not looked at. */
create function public.get_notifications() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me    public.profiles := private.verified_me();
  items jsonb;
begin
  items :=
    coalesce((select jsonb_agg(jsonb_build_object('type', 'message', 'id', t.id, 'from', private.card(t.u, false), 'createdAt', t.last_at, 'count', t.n) order by t.last_at desc)
                from (select u, u.id, count(*)::int as n, max(m.created_at) as last_at
                        from messages m join profiles u on u.id = m.sender_id
                       where m.recipient_id = me.id and m.read_at is null and m.deleted_at is null group by u.id order by last_at desc limit 20) t), '[]'::jsonb)
    || coalesce((select jsonb_agg(jsonb_build_object('type', 'connection_request', 'id', r.id, 'from', private.card(u, false), 'createdAt', r.created_at) order by r.created_at desc)
                   from connection_requests r join profiles u on u.id = r.requester_id
                  where r.recipient_id = me.id and r.status = 'pending' and u.deleted_at is null), '[]'::jsonb)
    || coalesce((select jsonb_agg(jsonb_build_object('type', 'qr_request', 'id', 'qr', 'from', private.card(t.u, false), 'createdAt', t.requested_at))
                   from (select u, s.requested_at from qr_shares s join profiles u on u.id = s.requested_by_user_id
                          where s.issuer_user_id = me.id and s.requested_at is not null and s.redeemed_at is null and s.declined_at is null
                            and s.revoked_at is null and s.expires_at > now()
                          order by s.requested_at desc limit 1) t), '[]'::jsonb)
    || coalesce((select jsonb_agg(jsonb_build_object('type', 'gratitude_card', 'id', t.id, 'from', private.card(t.u, false), 'createdAt', t.created_at,
                                                     'valuePoints', t.value_points, 'message', t.message) order by t.created_at desc)
                   from (select u, c.id, c.created_at, c.value_points, c.message from gratitude_cards c join profiles u on u.id = c.sender_id
                          where c.recipient_id = me.id and c.seen_at is null order by c.created_at desc limit 20) t), '[]'::jsonb);
  return jsonb_build_object('items', items, 'unread', jsonb_array_length(items),
                            'unreadMessages', (select count(*) from messages where recipient_id = me.id and read_at is null));
end $$;

-- ===== messages =====
/** Conversations, newest first: the other member, the last message and my unread count. */
create function public.list_conversations() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me     public.profiles := private.verified_me();
  result jsonb;
begin
  with mine as (select m, m.created_at, m.id, case when m.sender_id = me.id then m.recipient_id else m.sender_id end as peer
                  from messages m where m.sender_id = me.id or m.recipient_id = me.id),
       last as (select distinct on (peer) * from mine order by peer, created_at desc, id desc),
       unread as (select sender_id as peer, count(*)::int as n from messages where recipient_id = me.id and read_at is null group by sender_id)
  select coalesce(jsonb_agg(jsonb_build_object('peer', private.party(u), 'last', private.message_json(l.m), 'unread', coalesce(un.n, 0)) order by l.created_at desc), '[]'::jsonb)
    into result
    from last l join profiles u on u.id = l.peer left join unread un on un.peer = l.peer;
  return jsonb_build_object('items', result);
end $$;

/** One thread, newest first, keyset paging by p_before; opening it marks the other side's messages read. */
create function public.get_thread(p_peer uuid, p_before timestamptz default null, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me      public.profiles := private.verified_me();
  peer    public.profiles;
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  result  jsonb;
begin
  select * into peer from profiles where id = p_peer;
  if peer.id is null or peer.id = me.id then perform private.fail('NOT_FOUND', 'Ez a tag nem található.', 404); end if;
  update messages set read_at = now() where recipient_id = me.id and sender_id = peer.id and read_at is null;
  with page as (
    select m, m.created_at, row_number() over (order by m.created_at desc, m.id desc) as rn
      from messages m
     where least(m.sender_id, m.recipient_id) = least(me.id, peer.id) and greatest(m.sender_id, m.recipient_id) = greatest(me.id, peer.id)
       and (p_before is null or m.created_at < p_before)
     order by m.created_at desc, m.id desc limit v_limit + 1)
  select jsonb_build_object(
           'items', coalesce(jsonb_agg(private.message_json(m) order by rn) filter (where rn <= v_limit), '[]'::jsonb),
           'nextBefore', case when count(*) > v_limit then min(created_at) filter (where rn <= v_limit) end)
    into result from page;
  return result || jsonb_build_object('peer', private.party(peer), 'canWrite', peer.deleted_at is null and private.mutual(me.id, peer.id));
end $$;

/** Text and/or one image (uploaded first as "<my id>/<uuid>.<ext>" into `message-images`) to a mutual contact. */
create function public.send_message(p_peer uuid, p_body text default null, p_image_key text default null, p_op_id text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me     public.profiles := private.verified_me();
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  m      public.messages;
begin
  if v_body is null and p_image_key is null then perform private.fail('VALIDATION', 'Írj valamit.'); end if;
  if char_length(v_body) > 2000 then perform private.fail('VALIDATION', 'Az üzenet legfeljebb 2000 karakter lehet.'); end if;
  if char_length(p_op_id) not between 8 and 64 then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
  if p_image_key is not null and p_image_key !~ ('^' || me.id || '/[0-9a-f-]{36}\.(jpg|png|webp)$') then perform private.fail('BAD_KEY', 'Hibás fájl.'); end if;
  if p_peer = me.id then perform private.fail('SELF_MESSAGE', 'Magadnak nem írhatsz üzenetet.'); end if;
  if not private.mutual(me.id, p_peer) or not exists (select 1 from profiles where id = p_peer and deleted_at is null) then
    perform private.fail('NOT_CONNECTED', 'Csak olyan tagnak írhatsz, akivel kölcsönösen elmentettétek egymás névjegyét.', 403);
  end if;
  select * into m from messages where sender_id = me.id and client_op_id = p_op_id;
  if m.id is null then
    if (select count(*) from messages where sender_id = me.id and created_at > now() - interval '1 minute') >= 60 then perform private.rate_limited(); end if;
    insert into messages (sender_id, recipient_id, body, image_key, client_op_id) values (me.id, p_peer, v_body, p_image_key, p_op_id) returning * into m;
  end if;
  return private.message_json(m);
end $$;

/** Edit the text of my own message; the partner sees "(szerkesztve)". */
create function public.edit_message(p_peer uuid, p_msg uuid, p_body text) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me     public.profiles := private.verified_me();
  v_body text := btrim(coalesce(p_body, ''));
  m      public.messages;
begin
  if v_body = '' then perform private.fail('VALIDATION', 'Írj valamit.'); end if;
  if char_length(v_body) > 2000 then perform private.fail('VALIDATION', 'Az üzenet legfeljebb 2000 karakter lehet.'); end if;
  update messages set body = v_body, edited_at = now() where id = p_msg and sender_id = me.id and recipient_id = p_peer and deleted_at is null returning * into m;
  if m.id is null then perform private.fail('NOT_FOUND', 'Ez az üzenet nem található, vagy nem a tiéd.', 404); end if;
  return private.message_json(m);
end $$;

/** Unsend my own message: the row stays as a placeholder for both sides, the text and the image are gone. */
create function public.unsend_message(p_peer uuid, p_msg uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me    public.profiles := private.verified_me();
  v_key text;
  m     public.messages;
begin
  select image_key into v_key from messages where id = p_msg and sender_id = me.id and recipient_id = p_peer and deleted_at is null for update;
  if not found then perform private.fail('NOT_FOUND', 'Ez az üzenet nem található, vagy nem a tiéd.', 404); end if;
  update messages set body = null, image_key = null, deleted_at = now() where id = p_msg returning * into m;
  return private.message_json(m) || jsonb_build_object('removedImageKey', v_key);   -- the client deletes the file
end $$;

/** Used by the storage policy of `message-images`: only the two sides of the message may read its image. */
create function public.can_read_message_image(p_path text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from messages m where m.image_key = p_path and auth.uid() in (m.sender_id, m.recipient_id)) $$;

-- ===== club calendar =====
/** Events in a date range (default: from a month ago for a year), oldest first, with the attendees and my own attendance. */
create function public.list_events(p_from timestamptz default null, p_to timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(private.event_json(e, me.id) order by e.starts_at, e.id) from events e
     where e.starts_at >= coalesce(p_from, now() - interval '31 days') and e.starts_at < coalesce(p_to, now() + interval '366 days')), '[]'::jsonb));
end $$;

/** Secret of my private iCalendar feed (created on first use). p_rotate: new secret, the old URL stops working. */
create function public.calendar_token(p_rotate boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.verified_me();
begin
  if me.calendar_token is null or p_rotate then
    update profiles set calendar_token = private.new_token() where id = me.id returning * into me;
  end if;
  return jsonb_build_object('token', me.calendar_token);
end $$;

/** For the `calendar-feed` edge function only (service role): the club calendar of the member who owns the secret. */
create function public.calendar_feed(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select (select jsonb_build_object('events', coalesce(jsonb_agg(jsonb_build_object(
                   'id', e.id, 'title', e.title, 'description', e.description, 'location', e.location, 'startsAt', e.starts_at, 'endsAt', e.ends_at,
                   'modifiedAt', e.modified_at, 'attending', exists (select 1 from event_attendees a where a.event_id = e.id and a.user_id = u.id)) order by e.starts_at), '[]'::jsonb))
            from events e where e.starts_at > now() - interval '1 year')
    from profiles u where u.calendar_token = p_token and u.deleted_at is null and char_length(p_token) >= 20 $$;

-- ===== admin page =====
create function public.admin_users(p_q text default '', p_limit int default 100, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me     public.profiles := private.admin_me();
  v_q    text := btrim(coalesce(p_q, ''));
  v_like text := private.like_pattern(v_q);
  result jsonb;
begin
  with hits as (select u from profiles u
                 where v_q = '' or u.full_name ilike v_like or u.company_name ilike v_like or u.email ilike v_like or v_q = any (u.tags))
  select jsonb_build_object('total', (select count(*) from hits),
           'items', coalesce((select jsonb_agg(private.admin_row(t.u) order by (t.u).created_at desc)
                                from (select u from hits order by (u).created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) t), '[]'::jsonb))
    into result;
  return result;
end $$;

/** Role, membership tier, tags, app base subscription and entitlements of one member. */
create function public.admin_update_user(p_id uuid, p_patch jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me public.profiles := private.admin_me();
  t  public.profiles;
  k  text;
begin
  select * into t from profiles where id = p_id for update;
  if t.id is null then perform private.fail('NOT_FOUND', 'Nincs ilyen felhasználó.', 404); end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('role', 'membershipTier', 'tags', 'appBaseUntil', 'entitlements') then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
  end loop;
  if p_patch ? 'role' then
    t.role := p_patch ->> 'role';
    if t.role is null or t.role not in ('USER', 'ADMIN') then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
    if t.id = me.id and t.role = 'USER' then perform private.fail('SELF_DEMOTE', 'A saját admin jogodat nem veheted el.'); end if;
  end if;
  if p_patch ? 'membershipTier' then
    t.membership_tier := p_patch ->> 'membershipTier';
    if t.membership_tier is null or t.membership_tier not in ('FREE', 'PAID', 'ZBC') then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
  end if;
  if p_patch ? 'tags' then
    t.tags := array(select distinct btrim(x) from jsonb_array_elements_text(p_patch -> 'tags') x where btrim(x) <> '');
    if coalesce(array_length(t.tags, 1), 0) > 30 or exists (select 1 from unnest(t.tags) x where char_length(x) > 40) then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
  end if;
  if p_patch ? 'appBaseUntil' then t.app_base_until := (p_patch ->> 'appBaseUntil')::timestamptz; end if;
  if p_patch ? 'entitlements' then
    t.entitlements := array(select distinct x from jsonb_array_elements_text(p_patch -> 'entitlements') x);
    if not t.entitlements <@ private.entitlement_keys() then perform private.fail('VALIDATION', 'Hibás adat.'); end if;
  end if;
  update profiles set role = t.role, membership_tier = t.membership_tier, tags = t.tags, app_base_until = t.app_base_until, entitlements = t.entitlements
   where id = t.id returning * into t;
  return private.admin_row(t);
end $$;

/** Club overview: counts, activity and the KETI top lists. */
create function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.admin_me();
begin
  return jsonb_build_object(
    'members', (select count(*) from profiles where deleted_at is null),
    'verified', (select count(*) from profiles where deleted_at is null and email_verified_at is not null),
    'active30', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'active7', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'cards', (select count(*) from gratitude_cards),
    'cardValue', (select coalesce(sum(value_points), 0) from gratitude_cards),
    'cards30', (select count(*) from gratitude_cards where created_at > now() - interval '30 days'),
    'connections', (select count(*) / 2 from contacts),
    'messages', (select count(*) from messages),
    'messages30', (select count(*) from messages where created_at > now() - interval '30 days'),
    'upcomingEvents', (select count(*) from events where starts_at > now()),
    'topKeti', private.top_members('keti', 5), 'topGiven', private.top_members('given', 5), 'topReceived', private.top_members('received', 5));
end $$;

create function public.admin_events() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.admin_me();
begin
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(private.event_json(t.e, null) order by (t.e).starts_at desc, (t.e).id)
      from (select e from events e order by e.starts_at desc, e.id limit 500) t), '[]'::jsonb));
end $$;

/** Create (p_id null) or edit an event. Fields: title, description, location, startsAt, endsAt, attendeeIds. */
create function public.admin_save_event(p_id uuid, p_event jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me public.profiles := private.admin_me();
  e  public.events;
begin
  if p_id is not null then
    select * into e from events where id = p_id for update;
    if e.id is null then perform private.fail('NOT_FOUND', 'Ez az esemény nem található.', 404); end if;
  end if;
  if p_event ? 'title' then e.title := btrim(coalesce(p_event ->> 'title', '')); end if;
  if coalesce(e.title, '') = '' then perform private.fail('VALIDATION', 'A cím kötelező.'); end if;
  if char_length(e.title) > 200 then perform private.fail('VALIDATION', 'Túl hosszú szöveg.'); end if;
  e.description := private.patch_text(p_event, 'description', e.description, 4000);
  e.location := private.patch_text(p_event, 'location', e.location, 300);
  begin
    if p_event ? 'startsAt' then e.starts_at := (p_event ->> 'startsAt')::timestamptz; end if;
    if p_event ? 'endsAt' then e.ends_at := (p_event ->> 'endsAt')::timestamptz; end if;
  exception when others then perform private.fail('VALIDATION', 'Hibás dátum.');
  end;
  if e.starts_at is null then perform private.fail('VALIDATION', 'A kezdés időpontja kötelező.'); end if;
  if e.ends_at is not null and e.ends_at < e.starts_at then perform private.fail('VALIDATION', 'A befejezés nem lehet korábban, mint a kezdés.'); end if;
  if p_id is null then
    insert into events (title, description, location, starts_at, ends_at, created_by) values (e.title, e.description, e.location, e.starts_at, e.ends_at, me.id) returning * into e;
  else
    update events set title = e.title, description = e.description, location = e.location, starts_at = e.starts_at, ends_at = e.ends_at where id = p_id returning * into e;
  end if;
  if p_event ? 'attendeeIds' then
    delete from event_attendees where event_id = e.id;
    insert into event_attendees (event_id, user_id)
      select distinct e.id, u.id from profiles u where u.deleted_at is null and u.id::text in (select jsonb_array_elements_text(p_event -> 'attendeeIds'));
  end if;
  return private.event_json(e, null);
end $$;

create function public.admin_delete_event(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.admin_me();
begin
  delete from events where id = p_id;
  if not found then perform private.fail('NOT_FOUND', 'Ez az esemény nem található.', 404); end if;
  return jsonb_build_object('ok', true);
end $$;

/** The sign-up whitelist. */
create function public.admin_allowed_members() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.profiles := private.admin_me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'email', a.email, 'fullName', a.full_name, 'used', a.used, 'createdAt', a.created_at) order by a.created_at desc)
                     from allowed_members a), '[]'::jsonb);
end $$;

create function public.admin_add_allowed_member(p_email text, p_full_name text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me      public.profiles := private.admin_me();
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then perform private.fail('VALIDATION', 'Hibás e-mail cím.'); end if;
  if exists (select 1 from profiles where email = v_email) then perform private.fail('ALREADY_REGISTERED', 'Ez az email cím már regisztrálva van.', 409); end if;
  insert into allowed_members (email, full_name, created_by) values (v_email, nullif(btrim(coalesce(p_full_name, '')), ''), me.id)
    on conflict (email) do update set full_name = excluded.full_name;
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_remove_allowed_member(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.profiles := private.admin_me();
begin
  delete from allowed_members where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.allowed_member_status(text) to anon;
revoke execute on function public.calendar_feed(text) from authenticated;   -- edge function (service role) only
