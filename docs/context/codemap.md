# Code map

| Path | What lives there |
|---|---|
| `src/App.tsx` | route table and the signed-in / verified guard |
| `src/api/client.ts` | the only place that talks to Supabase: `api.*` (auth, RPC calls, uploads) and `ApiError` |
| `src/api/admin.ts` | admin page calls |
| `src/api/types.ts` | JSON shapes returned by the SQL functions |
| `src/integrations/supabase/client.ts` | Supabase client (Lovable may regenerate it; only `supabase` is imported from it) |
| `src/store/session.ts` | the signed-in member (`useSession`) |
| `src/pages/` | one file per page; `src/pages/auth/` = signed-out pages |
| `src/components/` | shared UI: `ui.tsx` (input, button), `Screen.tsx`, `AppHeader`, `TabsLayout`, `CardView` (business card), `FeaturePages` (service / module pages), connection and gratitude pieces |
| `src/lib/catalog.ts`, `catalogDetails.ts`, `covers.ts` | the 9 services + 9 modules: texts, order, cover photos |
| `src/lib/accessRules.ts` | catalog access rules as tested; twin of `private.resolve_access` in SQL |
| `src/lib/` (rest) | navigation after login, confirm dialog, vCard, notifications and home queries |
| `src/theme.ts`, `tailwind.config.ts`, `src/index.css` | colours and type scale |
| `supabase/migrations/…_zbc_schema.sql` | tables, RLS, `private.*` helpers, and every API function (`public.*`) |
| `supabase/migrations/…_zbc_storage.sql` | storage buckets and their policies |
| `supabase/functions/calendar-feed/` | iCalendar feed (public by secret token) |
| `supabase/tests/` | `smoke.sql` behaviour test + a stub to run it on plain PostgreSQL |
| `test/` | unit tests (`npm test`) |

Conventions: SQL errors for the user go through `private.fail(code, message, status)`; functions return camelCase
JSON; a deliberate shortcut is marked `shortcut: <the limit>, <when to upgrade>` in the code.
