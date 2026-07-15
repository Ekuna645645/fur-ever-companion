-- Pets, bookings, the order timeline, and the admin activity feed.

create type public.booking_status as enum (
  'pending',     -- waiting for a provider to accept
  'accepted',    -- claimed by a provider
  'in_progress',
  'completed',
  'cancelled',   -- called off by the customer
  'declined'     -- handed back by the provider, returns to the pool
);

create table public.pets (
  id uuid primary key default gen_random_uuid(),
  -- Defaults to the caller so an insert can never land a pet under the wrong
  -- owner. The RLS with-check pins it to auth.uid() regardless; this just makes
  -- the common insert path (owner omitted) do the right thing instead of failing.
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  species text,
  breed text,
  age_years int check (age_years is null or (age_years >= 0 and age_years < 60)),
  photo_url text,
  notes text,
  created_at timestamptz not null default now()
);

create index pets_owner_idx on public.pets (owner_id);

-- Short human-readable code shown to the customer, e.g. MF-7QK2ZP.
-- Derived from gen_random_uuid() (a core function, always on the search path)
-- rather than pgcrypto's gen_random_bytes(), which lives in the `extensions`
-- schema on hosted Supabase and is not resolvable from inside a plain
-- language-sql function there — the same six hex chars, no extension dependency.
create or replace function public.generate_booking_ref()
returns text
language sql
volatile
as $$
  select 'MF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
$$;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default public.generate_booking_ref(),
  customer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider_id uuid references auth.users (id) on delete set null,
  pet_id uuid references public.pets (id) on delete set null,
  service public.service_type not null,
  status public.booking_status not null default 'pending',
  scheduled_for timestamptz not null,
  address text,
  dropoff_address text,
  notes text,
  price_cents int check (price_cents is null or price_cents >= 0),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,

  -- A booking is either unclaimed and pending, or claimed and not pending.
  constraint bookings_claim_consistent check (
    (status = 'pending' and provider_id is null)
    or (status in ('cancelled', 'declined'))
    or (status in ('accepted', 'in_progress', 'completed') and provider_id is not null)
  )
);

create index bookings_customer_idx on public.bookings (customer_id, created_at desc);
create index bookings_provider_idx on public.bookings (provider_id, created_at desc);
-- Drives the provider's "available jobs" pool query.
create index bookings_pool_idx on public.bookings (service, status, scheduled_for)
  where status = 'pending';

-- Append-only timeline of every status change on a booking.
create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  from_status public.booking_status,
  to_status public.booking_status not null,
  note text,
  created_at timestamptz not null default now()
);

create index booking_events_booking_idx on public.booking_events (booking_id, created_at);

-- Everything the admin can see about what a user did: page views, form
-- submissions, logins, bookings. Written by the app and by triggers.
create table public.activity_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  event_type text not null,
  entity_type text,
  entity_id text,
  path text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index activity_events_user_idx on public.activity_events (user_id, created_at desc);
create index activity_events_type_idx on public.activity_events (event_type, created_at desc);
create index activity_events_recent_idx on public.activity_events (created_at desc);

-- ---------------------------------------------------------------------------
-- Signup: create the profile and the requested role in one shot.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _requested text := nullif(new.raw_user_meta_data ->> 'role', '');
  _role public.app_role;
  _status public.role_status;
begin
  insert into public.profiles (id, email, full_name, phone, city)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    nullif(new.raw_user_meta_data ->> 'city', '')
  );

  -- Anything unrecognised falls back to customer.
  begin
    _role := coalesce(_requested, 'customer')::public.app_role;
  exception when invalid_text_representation then
    _role := 'customer';
  end;

  -- Admin is never self-assignable from the signup form, no matter what the
  -- client sends in user metadata.
  if _role = 'admin' then
    _role := 'customer';
  end if;

  -- Customers are live immediately; providers wait for an admin to approve.
  _status := case when _role = 'customer' then 'approved' else 'pending' end;

  insert into public.user_roles (user_id, role, status)
  values (new.id, _role, _status);

  insert into public.activity_events (user_id, event_type, metadata)
  values (
    new.id,
    'signup',
    jsonb_build_object('role', _role, 'status', _status)
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Booking timeline + activity, written automatically.
-- ---------------------------------------------------------------------------

create or replace function public.log_booking_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.booking_events (booking_id, actor_id, from_status, to_status)
    values (new.id, new.customer_id, null, new.status);

    insert into public.activity_events (user_id, event_type, entity_type, entity_id, metadata)
    values (
      new.customer_id,
      'booking_created',
      'booking',
      new.id::text,
      jsonb_build_object('ref', new.ref, 'service', new.service, 'scheduled_for', new.scheduled_for)
    );

  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.booking_events (booking_id, actor_id, from_status, to_status)
    values (new.id, auth.uid(), old.status, new.status);

    insert into public.activity_events (user_id, event_type, entity_type, entity_id, metadata)
    values (
      coalesce(auth.uid(), new.customer_id),
      'booking_' || new.status::text,
      'booking',
      new.id::text,
      jsonb_build_object(
        'ref', new.ref,
        'service', new.service,
        'from', old.status,
        'to', new.status,
        'provider_id', new.provider_id
      )
    );
  end if;

  return new;
end;
$$;

create trigger bookings_log_change
  after insert or update on public.bookings
  for each row execute function public.log_booking_change();

-- ---------------------------------------------------------------------------
-- State transitions. These run as SECURITY DEFINER so the claim is atomic and
-- the rules live in one place instead of being spread across UPDATE policies.
-- ---------------------------------------------------------------------------

-- Claim an unassigned job. The WHERE clause is the race guard: two providers
-- hitting Accept at the same moment means exactly one UPDATE matches a row.
create or replace function public.accept_booking(_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  _service public.service_type;
  _row public.bookings;
begin
  select service into _service from public.bookings where id = _booking_id;

  if _service is null then
    raise exception 'Booking not found' using errcode = 'no_data_found';
  end if;

  if not public.is_provider_for(_service) then
    raise exception 'You are not an approved provider for this service'
      using errcode = 'insufficient_privilege';
  end if;

  update public.bookings
     set provider_id = auth.uid(),
         status = 'accepted',
         accepted_at = now()
   where id = _booking_id
     and status = 'pending'
     and provider_id is null
  returning * into _row;

  if _row.id is null then
    raise exception 'This job has already been taken' using errcode = 'lock_not_available';
  end if;

  return _row;
end;
$$;

-- Provider moves their own job forward, or hands it back to the pool.
create or replace function public.update_booking_status(
  _booking_id uuid,
  _status public.booking_status,
  _note text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  _row public.bookings;
  _is_provider boolean;
  _is_customer boolean;
begin
  select
    provider_id = auth.uid(),
    customer_id = auth.uid()
  into _is_provider, _is_customer
  from public.bookings
  where id = _booking_id;

  if _is_provider is null and _is_customer is null then
    raise exception 'Booking not found' using errcode = 'no_data_found';
  end if;

  if not (coalesce(_is_provider, false) or coalesce(_is_customer, false) or public.is_admin()) then
    raise exception 'Not your booking' using errcode = 'insufficient_privilege';
  end if;

  -- A customer may only cancel; the rest of the lifecycle belongs to the provider.
  if coalesce(_is_customer, false)
     and not coalesce(_is_provider, false)
     and not public.is_admin()
     and _status <> 'cancelled' then
    raise exception 'Customers can only cancel a booking' using errcode = 'insufficient_privilege';
  end if;

  update public.bookings
     set status = _status,
         -- Declining releases the job back into the pool for someone else.
         provider_id   = case when _status = 'declined' then null else provider_id end,
         accepted_at   = case when _status = 'declined' then null else accepted_at end,
         completed_at  = case when _status = 'completed' then now() else completed_at end,
         cancelled_at  = case when _status = 'cancelled' then now() else cancelled_at end,
         notes         = case when _note is null then notes else notes end
   where id = _booking_id
  returning * into _row;

  -- 'declined' means "back to the pool", so reopen it for the next provider.
  if _status = 'declined' then
    update public.bookings set status = 'pending' where id = _booking_id returning * into _row;
  end if;

  return _row;
end;
$$;

-- Admin approves or rejects a pending provider application.
create or replace function public.set_role_status(
  _user_id uuid,
  _role public.app_role,
  _status public.role_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege';
  end if;

  update public.user_roles
     set status = _status,
         approved_by = auth.uid(),
         approved_at = now()
   where user_id = _user_id
     and role = _role;

  insert into public.activity_events (user_id, event_type, entity_type, entity_id, metadata)
  values (
    _user_id,
    'role_' || _status::text,
    'user_role',
    _user_id::text,
    jsonb_build_object('role', _role, 'status', _status, 'by', auth.uid())
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.pets enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_events enable row level security;
alter table public.activity_events enable row level security;

-- Pets ----------------------------------------------------------------------

create policy "pets: owner manages own"
  on public.pets for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "pets: admin reads all"
  on public.pets for select
  to authenticated
  using (public.is_admin());

-- A provider needs the pet's details for jobs they can act on: anything in
-- their pool, plus anything already assigned to them. Nothing else.
create policy "pets: provider reads pets on visible jobs"
  on public.pets for select
  to authenticated
  using (
    exists (
      select 1
      from public.bookings b
      where b.pet_id = pets.id
        and (
          b.provider_id = auth.uid()
          or (b.status = 'pending' and public.is_provider_for(b.service))
        )
    )
  );

-- Bookings ------------------------------------------------------------------

create policy "bookings: customer reads own"
  on public.bookings for select
  to authenticated
  using (customer_id = auth.uid());

create policy "bookings: customer creates own"
  on public.bookings for insert
  to authenticated
  with check (
    customer_id = auth.uid()
    and status = 'pending'
    and provider_id is null
    and (pet_id is null or exists (
      select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid()
    ))
  );

create policy "bookings: provider reads pool and own jobs"
  on public.bookings for select
  to authenticated
  using (
    provider_id = auth.uid()
    or (status = 'pending' and public.is_provider_for(service))
  );

create policy "bookings: admin reads all"
  on public.bookings for select
  to authenticated
  using (public.is_admin());

create policy "bookings: admin writes"
  on public.bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Note: customers and providers do NOT get a direct UPDATE policy. Every state
-- change goes through accept_booking / update_booking_status, which enforce the
-- transition rules. A direct UPDATE grant would let a provider set
-- provider_id = themselves on someone else's job.

-- Booking events ------------------------------------------------------------

create policy "booking_events: visible with the booking"
  on public.booking_events for select
  to authenticated
  using (
    exists (
      select 1
      from public.bookings b
      where b.id = booking_events.booking_id
        and (b.customer_id = auth.uid() or b.provider_id = auth.uid() or public.is_admin())
    )
  );

-- Activity ------------------------------------------------------------------

create policy "activity: user writes own"
  on public.activity_events for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "activity: user reads own"
  on public.activity_events for select
  to authenticated
  using (user_id = auth.uid());

-- The admin tracking surface: the only role that can read the whole feed.
create policy "activity: admin reads all"
  on public.activity_events for select
  to authenticated
  using (public.is_admin());
