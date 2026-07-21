# My Friend — setup

> Getting it running. For how the system is built — architecture, data model,
> roles, payments, i18n, deployment — see **[ARCHITECTURE.md](ARCHITECTURE.md)**.

Pet-care marketplace: pet parents book taxi / grooming / sitting, and approved
providers claim the jobs. TanStack Start (SSR) + Supabase (Postgres, Auth, RLS),
deployed on Vercel.

## Roles

| Role              | Signs up as                    | Can do                                                        |
| ----------------- | ------------------------------ | ------------------------------------------------------------- |
| `customer`        | self-serve, live immediately   | Add pets, book services, cancel their own bookings            |
| `pet_taxi_driver` | applies, **admin must approve** | See the pet-taxi job pool, accept jobs, run them to completion |
| `pet_groomer`     | applies, **admin must approve** | Same, for grooming jobs                                        |
| `pet_sitter`      | applies, **admin must approve** | Same, for sitting jobs                                         |
| `admin`           | **granted out of band**        | Every account, every booking, the full activity trail, approvals |
| `super_admin`     | **granted out of band**        | Everything an admin can, plus the `/admin/health` system console  |

Roles live in their own `user_roles` table, not on `profiles`. Users can update
their own profile, so a `role` column there would let anyone make themselves an
admin with one UPDATE.

## 1. Supabase

Create a project, then from **Project Settings → API** copy the URL and the
anon/publishable key into `.env`:

```bash
cp .env.example .env
# fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
```

Never put the `service_role` key in a `VITE_*` variable — those are compiled into
the browser bundle, and service_role bypasses row-level security entirely. The
app never needs it: the admin's power comes from their role in the database, not
from a privileged key.

### Push the schema

```bash
npx supabase login                    # opens a browser
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

### Turn off email confirmation (for testing)

**Authentication → Providers → Email → Confirm email: off.** With it on, signup
returns no session and the app shows a "check your inbox" panel instead of
logging you in — correct behaviour, just slow to test against.

### Make yourself the admin

Admin is deliberately not selectable at signup — the database trigger downgrades
any account that tries. Sign up normally, then run this once in the Supabase SQL
editor:

```sql
select public.promote_to_admin('you@example.com');
```

### Make yourself a super admin (system health console)

The super admin is an admin plus the `/admin/health` console (live database size,
connections, cache hit ratio, per-table sizes, auth/booking counts, connection
latency). Same out-of-band grant — sign up, then run once in the SQL editor:

```sql
select public.promote_to_super_admin('you@example.com');
```

Host-level CPU/RAM aren't exposed to Postgres, so the console reads everything it
can from the database in real time and points you at the Supabase dashboard's
**Reports** tab for OS metrics. The storage bar references the 500 MB Free-plan
limit — change `DB_QUOTA_BYTES` in `src/routes/_authed/admin/health.tsx` if you're
on a paid plan.

### Fix the confirmation-email link (Site URL)

Supabase builds confirmation/reset links from the project's **Site URL**, which
ships defaulted to `http://localhost:3000` — so signups on the live site email a
localhost link. In the dashboard: **Authentication → URL Configuration**

- **Site URL:** your production URL (e.g. `https://your-app.vercel.app`)
- **Redirect URLs:** add both your production URL and `http://localhost:3000/**`
  (and any Vercel preview pattern) so local dev and previews keep working.

The app does **not** pass a per-request `emailRedirectTo` — behind Vercel the
same app answers on several hostnames, and passing a redirect that isn't in the
allow list makes `signUp` fail with "Invalid path specified in request URL". It
relies on the Site URL above instead, which always resolves correctly.

## 2. Run it

```bash
bun install
bun dev
```

## 3. Deploy to Vercel

The Nitro preset is set to `vercel` in `vite.config.ts`, so `bun run build`
emits `.vercel/output` (Build Output API v3) and Vercel picks it up with no extra
configuration.

Add the same two variables under **Project Settings → Environment Variables**
(Production, Preview and Development). The build will fail loudly if they are
missing, which is intentional — a silently unauthenticated app is worse.

## How the booking flow works

1. A customer books a service. The row lands in `bookings` as `pending` with no
   provider — that *is* the job pool.
2. Every approved provider for that service sees it. RLS does the filtering: the
   policy only exposes pending rows whose service matches a role the caller is
   approved for, so a groomer cannot see taxi jobs even if they craft the query
   by hand.
3. First to accept wins. `accept_booking()` claims the row with a conditional
   `UPDATE ... WHERE status = 'pending' AND provider_id IS NULL`, so when two
   providers tap Accept at the same moment exactly one succeeds and the other
   gets a clean "already taken".
4. The provider moves it `in_progress` → `completed`, or returns it to the pool
   (`declined`, which resets it to `pending` for someone else).

Every status change writes a `booking_events` row, and every meaningful action
writes an `activity_events` row. That feed is what the admin reads at
`/admin/users/$userId`.

## Security notes

- Every table has RLS enabled, and the app talks to Postgres exclusively through
  the anon key. The policies are the security boundary; the server functions are
  a convenience layer for nice error messages, not a wall.
- Booking state changes go through `SECURITY DEFINER` functions rather than
  direct UPDATE grants. A blanket UPDATE policy on `bookings` would let a
  provider set `provider_id = themselves` on someone else's job.
- `auth.getUser()` is used everywhere instead of `auth.getSession()`.
  `getSession()` decodes the cookie and trusts it; `getUser()` revalidates the
  JWT against the auth server. A hand-edited cookie must not be able to claim
  `role: admin`.
- Auth cookies are intentionally **not** `httpOnly` — `@supabase/ssr`'s browser
  client reads them back from `document.cookie` to rehydrate the session.
