# My Friend — Technical Documentation

A pet-care marketplace: pet parents book services (taxi, grooming, sitting, walking,
training, vet visits, clinic appointments), buy from a pet store, and talk to
support. Vetted partners claim jobs. Admins oversee everything.

- **Repo:** `Ekuna645645/fur-ever-companion` (branch `main` = production)
- **Hosting:** Vercel (SSR)
- **Backend:** Supabase (Postgres + Auth + Realtime)
- **Payments:** Stripe Checkout (hosted)

---

## 1. Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | **TanStack Start** (SSR) + React 19 | File-based routing, server functions |
| Router / data | TanStack Router + TanStack Query | Route context carries session + language |
| Styling | Tailwind CSS v4 + shadcn/ui (Radix) | Design tokens in `src/styles.css` |
| Backend | Supabase Postgres | RLS on every table |
| Auth | Supabase Auth (email + password) | Cookie-based sessions for SSR |
| Realtime | Supabase Realtime | Support chat only |
| Payments | Stripe Checkout | REST API, no SDK dependency |
| Validation | Zod | On every server-function input |
| Build/deploy | Vite + Nitro (`vercel` preset) | Emits Build Output API v3 |

No ORM: the app talks to Postgres through PostgREST (`@supabase/supabase-js`) and
SQL functions. Business rules that must not be bypassed live **in the database**.

---

## 2. Architecture

```mermaid
flowchart TB
    B[Browser] -->|HTTPS| V[Vercel · Nitro SSR function]
    V -->|SSR render + server functions| SB[(Supabase Postgres)]
    V -->|anon key + user JWT| SB
    V -->|service role · privileged ops only| SB
    V -->|REST| ST[Stripe Checkout]
    B -->|Realtime websocket · chat| SB
    B -->|redirect to pay| ST
    ST -->|redirect back with session_id| B
```

### Request lifecycle

1. Vercel routes **every** path to the single Nitro server function
   (`.vercel/output/config.json`: `/(.*) → /__server`); `/assets/*` is served
   statically.
2. The root route's `beforeLoad` resolves **who** and **what language** once per
   navigation and puts both in router context:
   - `fetchSession()` → `SessionUser | null`
   - `fetchLang()` → `"en" | "ka" | "ru"` (from a cookie)
3. Route guards read that context (no extra round trips).
4. Components fetch through TanStack Query using the option objects in
   `src/lib/queries.ts`, which call **server functions** in `src/rpc/*`.
5. Server functions run on Vercel, talk to Supabase with the **anon key plus the
   user's cookie session**, so RLS applies to them exactly as it would to a browser.

### The two-tier security model

> **The database is the security boundary. The app is a convenience layer.**

- Every table has **RLS enabled**. The app only ever holds the anon/publishable
  key, which grants nothing on its own.
- `requireUser()` / `requireAdmin()` / `requireOperator()` / `requireSuperAdmin()`
  in `src/rpc/guards.ts` exist to return friendly errors, **not** to protect data.
  If a guard were missing, RLS would still deny.
- State transitions that must not be forgeable (claiming a job, marking an order
  paid, approving a role) are `SECURITY DEFINER` SQL functions, not table UPDATEs.
  There is deliberately **no** direct UPDATE policy on `bookings` or `orders` for
  customers/providers — a blanket grant would let a provider assign themselves
  someone else's job.
- Two identity checks are load-bearing:
  - `auth.getUser()` is used everywhere, never `auth.getSession()`. `getSession()`
    decodes the cookie and trusts it; `getUser()` revalidates the JWT against the
    auth server, so a hand-edited cookie can't claim `role: admin`.
  - Roles live in their own `user_roles` table, **never** as a column on
    `profiles`. Users can update their own profile, so a `role` column there would
    be self-service privilege escalation.

---

## 3. Hosting — Vercel

### Build

`vite.config.ts` wraps `@lovable.dev/vite-tanstack-config` and overrides the Nitro
preset:

```ts
nitro: { preset: "vercel" }
```

The wrapper applies `cloudflare-module` as a *default* preset and merges ours over
it, so a real build emits **`.vercel/output`** (Build Output API v3):

```
.vercel/output/
├── config.json                    # routes: /assets/* static, /(.*) → /__server
├── static/assets/…                # client bundle, images (incl. the favicon logo)
└── functions/__server.func/       # the SSR + server-function handler
```

`bun run build` produces this; Vercel picks it up with no extra configuration.
Inside a Lovable sandbox the wrapper forces the preset back to Cloudflare — that
only affects Lovable's own preview, not the Vercel build.

### Deploy flow

Push to `main` → Vercel builds → production alias updates. There is no separate
deploy step and **Vercel does not run database migrations** (see §4).

### SSR error handling

`src/server.ts` wraps the Nitro entry. h3 swallows in-handler throws into a JSON
`{"unhandled":true}` 500; that wrapper detects those and renders a real HTML error
page instead. `src/start.ts` adds request middleware for the same reason.

---

## 4. Backend — Supabase

Project ref `dwsqvgiedbwtdlizqivl` (the ref is public — it appears in every client
request URL; the *keys* are what matter).

### Auth & sessions

- Email + password (`signInWithPassword`). Signup metadata drives role creation.
- `@supabase/ssr` stores the session in **cookies**, not localStorage, so SSR can
  read it on the very first request — otherwise every guarded page would render
  logged-out then flip after hydration.
- Cookies are intentionally **not `httpOnly`**: the browser client reads them back
  from `document.cookie` to rehydrate. Exposure is equivalent to the localStorage
  default (a short-lived JWT).
- `setAll` forwards Supabase's no-store cache headers (added in `@supabase/ssr`
  0.12) so a CDN never caches a response carrying a rotated auth cookie.

### Migrations

Schema is **migration-only** — never edit the hosted DB by hand.

```bash
npx supabase link --project-ref dwsqvgiedbwtdlizqivl
npx supabase db push     # apply pending migrations to hosted
npx supabase db reset    # rebuild the LOCAL database from scratch
```

Rules learned the hard way:

- **A migration already pushed is immutable.** To change a function/view, add a
  *new* migration with `CREATE OR REPLACE`.
- **`ALTER TYPE … ADD VALUE` needs its own migration.** Postgres won't let a new
  enum value be *used* in the transaction that adds it.
- **RLS is not enough — tables also need GRANTs.** Migrations run as `postgres`,
  whose default privileges give `anon`/`authenticated` nothing. A table with
  perfect policies but no GRANT returns *"permission denied for table …"*. See
  `…130000_grants.sql` and `…140500_v2_grants.sql`.
- **Avoid `pgcrypto` in `language sql` functions.** `gen_random_bytes()` lives in
  the `extensions` schema on hosted Supabase and isn't on the search path there —
  it works locally and fails on push. Use core `gen_random_uuid()` instead.

### Service role

`src/lib/supabase/admin.ts` builds a service-role client (bypasses RLS). It is
used in exactly two places, both server-side and both after an external fact is
verified:

1. **`confirmCheckout`** — only after Stripe confirms `payment_status === "paid"`
   *and* the order is verified to belong to the caller.
2. **`flushOutboxInternal`** — reading/updating the messaging outbox, which has no
   client write policy at all.

`SUPABASE_SERVICE_ROLE_KEY` is a plain (non-`VITE_`) env var so it never reaches
the browser bundle. When it's absent both features degrade gracefully.

---

## 5. Data model

15 tables, 5 views, 13 enums, ~30 functions. Grouped by domain:

### Identity & roles
| Object | Purpose |
| --- | --- |
| `profiles` | 1:1 with `auth.users` — name, phone, city, `last_seen_at` |
| `user_roles` | `(user_id, role, status)` — a user may hold **several** roles |
| `app_role` | `super_admin, admin, operator, customer, pet_taxi_driver, pet_groomer, pet_sitter, pet_walker, pet_trainer, veterinarian, vet_clinic` |
| `role_status` | `pending, approved, rejected` |
| `has_role`, `is_admin`, `is_operator`, `is_super_admin` | `SECURITY DEFINER` predicates used by policies (definer avoids infinite RLS recursion on `user_roles`) |
| `handle_new_user` | Trigger on `auth.users` — creates the profile and role rows; strips privileged roles that a client might forge |

### Pets & bookings
`pets`, `bookings`, `booking_events` (append-only status timeline), `activity_events`
(the admin's interaction trail).

`service_type`: `pet_taxi, grooming, sitting, walking, training, vet_visit, clinic`.
`booking_status`: `pending, accepted, in_progress, completed, cancelled, declined`.

`role_for_service()` is the single source of truth mapping a service to the
provider role allowed to fulfil it.

### Store
`products` (with `name_ka`/`name_ru`/`description_ka`/`description_ru` for
translations), `orders`, `order_items`.
`order_status`: `pending_payment, paid, fulfilling, ready, completed, cancelled, refunded`.
`fulfillment_method`: `delivery, pickup`.

### Support chat
`chat_conversations`, `chat_messages` — both published to `supabase_realtime`.

### Messaging
`messages_outbox` — booking notifications queued by a trigger, sent (or simulated)
by the app.

### Views (all `security_invoker = on`)
`security_invoker` means a view runs with the **caller's** permissions, so
underlying RLS still applies. Without it a view runs as its owner and leaks.

| View | Purpose |
| --- | --- |
| `user_overview` | One row per user, collapsed to a primary role by precedence. **Excludes super admins.** |
| `pending_applications` | One row per *pending provider role* — a multi-role partner appears once per application |
| `booking_overview` | Bookings with customer/provider/pet resolved |
| `order_overview` | Orders with customer + item counts |
| `chat_overview` | Conversations with customer/operator names |

---

## 6. Roles & permissions

| Role | Granted by | Can |
| --- | --- | --- |
| `customer` | Self-serve at signup (approved immediately) | Pets, bookings, store, chat, reminders |
| provider ×7 | Applies at signup → **admin approves** | See the job pool for *their* services, claim and run jobs |
| `operator` | Admin (user detail page) | Support console only |
| `admin` | Out of band (`promote_to_admin`) | Accounts, bookings, orders, products, partners, activity, approvals |
| `super_admin` | Out of band (`promote_to_super_admin`) | Everything + `/admin/health`. **Hidden owner account** |

Notes:

- **A partner can hold several provider roles.** Each is approved independently;
  the job pool is the union of the services they're approved for — enforced by RLS,
  not by a client-side filter.
- **Privileged roles are never self-assignable.** `handle_new_user` downgrades
  `admin`/`super_admin`/`operator` to `customer` no matter what the client sends.
- **Super admins are invisible**: excluded from the accounts list, activity feed
  and stats, and their profile name is cleared on promotion. Staff dashboards show
  a *role*, never a personal name.
- Precedence when a user holds several roles (`primaryRole()` in `src/rpc/auth.ts`
  and the `user_overview` ranking — keep them in sync):
  `super_admin → admin → operator → approved provider → pending provider → customer`

---

## 7. Feature deep-dives

### Booking lifecycle

1. Customer creates a booking → row lands `pending` with `provider_id NULL`. **That
   row *is* the job pool.**
2. Every approved provider for that service sees it. RLS does the filtering: the
   policy only exposes pending rows whose service matches a role the caller is
   approved for, so a groomer cannot see taxi jobs even by crafting the query.
3. **First to accept wins.** `accept_booking()` claims it with a conditional
   `UPDATE … WHERE status='pending' AND provider_id IS NULL` — when two providers
   tap Accept simultaneously exactly one UPDATE matches a row; the other gets a
   clean *"already taken"*.
4. Provider moves it `in_progress → completed`, or `declined` (which resets to
   `pending`, back into the pool).

Every transition writes a `booking_events` row, an `activity_events` row, an
in-app `notifications` row, and (for key moments) a `messages_outbox` row.

### Store & payments

```
cart (client, localStorage)
  → createCheckout        · create_order() prices every line FROM THE DB
                            and RESERVES stock under SELECT … FOR UPDATE
  → Stripe Checkout       · hosted page; card data never touches our app
  → back to /app/orders?checkout=success&session_id=…
  → confirmCheckout       · re-fetches the session from Stripe (source of truth),
                            verifies ownership, then service-role marks it paid
```

Design decisions:

- **The client never names a price.** `create_order()` reads `price_cents` from
  `products`; the cart's numbers are display-only.
- **Stock is reserved at order creation**, not at payment, under a row lock — so
  two people can't both buy the last unit. It's returned to the shelf on cancel or
  refund (`restore_order_stock()`), and customers can cancel their own unpaid
  order (`cancel_my_order()`) so an abandoned checkout doesn't hold stock forever.
- **`mark_order_paid` is revoked from client roles.** Only the service role can
  call it, and only after Stripe verification — a customer can't mark their own
  order paid.
- No webhook: confirmation happens on the success redirect. If that call *throws*
  (network blip), the URL params are deliberately **kept** so a refresh retries —
  never stranding a card that was actually charged. A definitive answer strips them.

### Support chat

- Floating widget (`src/components/support-widget.tsx`) for signed-in non-staff,
  rendered site-wide from the root.
- Realtime: the browser client subscribes to `postgres_changes` INSERTs filtered
  by `conversation_id`. **RLS applies to the realtime stream too**, so a client
  only receives rows it may read.
- The browser Supabase client is created **lazily** and only used inside effects,
  so it never runs during SSR.
- Operators/admins answer from `/admin/support`.

### Messaging (SMS / WhatsApp)

- A trigger enqueues a `messages_outbox` row on booking created / accepted /
  completed (marked `skipped` when the customer has no phone).
- `flushOutboxInternal()` sends via **WhatsApp Cloud API** or **Twilio** if a token
  is configured; otherwise it marks each message `simulated` — so the pipeline is
  exercised end to end today and turns real the moment a token is added.
- Sending is **atomically claimed** (stamp `sent_at` while still null) so two
  overlapping flushes can't double-send.
- Fire-and-forget: a messaging failure can never fail a booking.

### Internationalisation (EN / GE / RU)

- Custom, dependency-free: flat dot-keyed dictionaries in
  `src/lib/i18n/dictionaries.ts`, `useT()` returns `{ t, lang, setLang }`.
- **SSR-safe**: language comes from the `mf_lang` cookie, read server-side in the
  root `beforeLoad`, so the server renders the right language and hydration
  matches. Switching is instant client-side (all three dictionaries are bundled).
- Missing keys fall back EN → the key itself, so an untranslated string degrades
  to English rather than breaking.
- Admin-entered product text uses `pickTranslation(base, ka, ru, lang)`.

### Health console (`/admin/health`, super admin only)

Reads real Postgres internals via `SECURITY DEFINER` functions that each re-check
`is_super_admin()`: database size, active/max connections, cache hit ratio, uptime,
per-table sizes, auth/booking counts, and measured round-trip latency.

Honest limitation: **host CPU/RAM are not exposed to Postgres**, so the page links
to Supabase's Reports rather than inventing numbers. The 500 MB storage bar is the
Free-plan reference (`DB_QUOTA_BYTES`).

---

## 8. Frontend

```
src/
├── routes/              # file-based; _authed.tsx is a pathless auth layout
├── rpc/                 # server functions (NOT "server/" — see gotcha below)
├── lib/                 # domain, queries, i18n, cart, session, supabase, stripe
└── components/          # dashboard-shell, booking-card, support-widget, ui/*
```

- **Route guards** live in `beforeLoad` and read `context.user`. They re-return the
  user so the context type narrows for descendants.
- **Data fetching**: always `useQuery` with the shared option objects. Deliberately
  **no route loaders and no `useSuspenseQuery`** — this app has no router↔query SSR
  dehydration set up, and either would break hydration.
- **Mutating server functions return `{ ok: true } | { ok: false, message }`; they
  do not throw.** Always check `result.ok`.
- **Design system**: warm cream / orange primary / teal secondary / green accent;
  `rounded-3xl` cards, pill buttons, `h-12 rounded-xl` inputs, Quicksand headings +
  Nunito body. Tokens in `src/styles.css`.
- **Cart** is client-only (`localStorage`), hydrated after mount to avoid SSR
  mismatch, and capped at 99/line to match the server validator.

---

## 9. Environment variables

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | **public** (browser bundle) | ✅ | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | **public** | ✅ | Anon/publishable key (RLS-gated) |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret**, server-only | for payments + SMS | Bypasses RLS; privileged ops |
| `STRIPE_SECRET_KEY` | **secret**, server-only | for the store | Use `sk_test_…` for testing |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | **secret** | optional | Real WhatsApp sending |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | **secret** | optional | Real SMS sending |

Rules:

- **Anything prefixed `VITE_` is compiled into the client bundle.** Never put a
  secret behind that prefix.
- `VITE_SUPABASE_URL` must be the **bare project URL** —
  `https://<ref>.supabase.co`, with no path. A URL ending in `/rest/v1` produces
  the confusing runtime error *"Invalid path specified in request URL"* on every
  auth call.
- Add all of these in **Vercel → Settings → Environment Variables** for Production,
  Preview and Development, then **redeploy** (env changes only apply to new builds).
- The app **fails loudly** if the two required vars are missing — a silently
  unauthenticated app is worse than a clear error.

### Supabase dashboard settings

- **Authentication → URL Configuration → Site URL** = the production URL. This is
  what confirmation/reset emails link to; it ships defaulted to
  `http://localhost:3000`. Add the production URL and `http://localhost:3000/**`
  to **Redirect URLs**.
- **Confirm email** can be off for fast testing. The built-in mailer is rate-limited
  to a handful per hour — wire real SMTP (e.g. Resend) before production.

---

## 10. Local development

```bash
bun install
cp .env.example .env          # fill in the two VITE_ values
npx supabase start            # local Postgres + Auth (Docker)
npx supabase db reset         # apply all migrations
bun dev
```

Point `.env` at either the local stack (`http://127.0.0.1:54321`) or the hosted
project — both work.

```bash
bun run build      # production build → .vercel/output
npx tsc --noEmit   # typecheck
npx eslint src     # lint (prettier runs as an error-level rule)
```

---

## 11. Operations

### Grant an admin / super admin
Sign up normally first, then in the Supabase SQL editor:

```sql
select public.promote_to_admin('someone@example.com');
select public.promote_to_super_admin('owner@example.com');  -- also clears the name
```

Both are `SECURITY DEFINER` and **revoked from every client role** — only the SQL
editor / service role can call them. Operators are granted from the UI (admin →
account → *Make support operator*).

### Troubleshooting

| Symptom | Cause |
| --- | --- |
| `Invalid path specified in request URL` | `VITE_SUPABASE_URL` has a path (e.g. `/rest/v1`) |
| `permission denied for table …` | Missing GRANT (RLS alone isn't enough) |
| `DEPLOYMENT_NOT_FOUND` (Vercel 404) | No live deployment at that hostname — check the real production URL |
| Confirmation email links to localhost | Supabase **Site URL** still default |
| `email rate limit exceeded` | Built-in Supabase mailer cap — turn off confirmation or add SMTP |
| Build fails: *import denied in client environment* | Server-only import pulled into the client bundle |

### The `src/rpc` naming gotcha
Server functions live in **`src/rpc/`**, not `src/server/`. TanStack Start's
import-protection plugin denies client imports matching `**/server/**`, so the
original `src/server/` directory broke the build even though the code was correct.

---

## 12. Known limitations & next steps

- **No Stripe webhook.** Payment is confirmed on the success redirect. A user who
  closes the tab mid-redirect leaves an unpaid order (cancellable by them). A
  webhook would make confirmation independent of the browser.
- **Messaging is simulate-mode** until a WhatsApp/Twilio token is set. Real sending
  also needs Meta template approval.
- **Translations are a first pass.** Deep admin strings fall back to English; keys
  are easy to add to `dictionaries.ts`.
- **No automated test suite in-repo.** Verification to date has been migration +
  RLS end-to-end checks run against a local database, typecheck/lint, SSR smoke
  tests, and adversarial agent review. A Playwright suite is the obvious next step.
- **Product images are URLs**, not uploads — Supabase Storage is wired for neither
  products nor pet photos yet.
- **Analytics/observability** beyond the health console and activity feed is absent.
