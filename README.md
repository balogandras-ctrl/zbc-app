# ZBC app (Zen Business Club)

The members' app of the Zen Business Club: digital business cards with QR exchange, the contact finder, gratitude
cards with the KETI ranking, direct messages, the club calendar and an admin page.

It is a React web app (Vite, TypeScript, Tailwind) on Supabase (Auth, Postgres, Storage, one edge function), laid
out the way Lovable expects, so it can be opened and edited there.

## Run it

```
npm install
copy .env.example .env      # then fill in the two Supabase values
npm run dev                 # http://localhost:8080
```

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run build` | production build into `dist/` |
| `npm run typecheck` | TypeScript check |
| `npm test` | unit tests (catalog and access rules, emoticons) |
| `supabase/tests/run-local.sh` | loads the schema into a scratch database on a plain PostgreSQL and runs the SQL behaviour test |

## Connect Supabase

1. Create a Supabase project (or connect one in Lovable).
2. Apply the two files in `supabase/migrations/` in order (Lovable does this when it syncs; with the CLI: `supabase db push`).
3. Deploy the edge function: `supabase functions deploy calendar-feed`.
4. Auth settings: set the **Site URL** to the app's address and add `<app address>/reset-password` to the redirect
   URLs. "Confirm email" can be on or off; the app handles both.
5. Put the project URL and the publishable (anon) key into `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).
6. First admin: register in the app, then run once in the SQL editor:
   `update public.profiles set role = 'ADMIN' where email = 'you@example.com';`
   From then on admins are managed on the app's Admin page (menu, admins only).

## How the backend works

- Accounts are Supabase Auth users; a trigger gives each one a row in `public.profiles`.
- The app never touches tables directly. Each screen calls a Postgres function through `supabase.rpc(...)`
  (all of them are in `supabase/migrations/20261204000001_zbc_schema.sql`, called from `src/api/client.ts`).
  The function checks who is calling and what they may do, and returns the JSON the screen shows.
- Row Level Security is on for every table with no write policies, so the functions are the only way in.
  **When adding a feature, add or extend a function; do not open a table with a policy** unless every column of it
  is safe for every member to read or write (role, tier and entitlements live in `profiles`).
- Profile photos are in the public `avatars` bucket under random names; message images are in the private
  `message-images` bucket and only the two sides of a message can read them.

## What is different from the previous (Expo + own API on AWS) version

| Area | Now |
|---|---|
| Native Android / iOS app, OTA updates | not included: this is a web app (it works in the phone browser) |
| Offline outbox | dropped; the app needs a connection |
| Notification e-mails (new gratitude card, connection request) | not sent; the in-app bell shows them. Account e-mails (confirmation, password reset) are sent by Supabase Auth |
| Google Calendar sync | not ported; the calendar page says so. The iCalendar feed (any calendar app can subscribe) works |
| Request rate limits | Supabase Auth limits logins; sending cards, messages and connection requests is limited in SQL |
| Image type check | by the storage bucket (declared type and 5 MB), no longer by file content |
| Admin console | the `/admin` page of the app |
| Zen Temple, landing page | separate projects, not in this repository |

No member data is in this repository. `supabase/seed.sql` holds invented demo accounts for a local Supabase only.

More detail for developers: `docs/context/codemap.md`.
