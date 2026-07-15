-- The Notifications Center (booking updates + pet reminders) and the partner
-- directory the admin curates.

create type public.notification_kind as enum ('booking', 'account', 'reminder');
create type public.reminder_kind as enum ('vaccine', 'meal', 'walk', 'grooming', 'vet', 'other');
create type public.partner_kind as enum ('veterinarian', 'salon', 'trainer', 'store', 'other');

-- ---------------------------------------------------------------------------
-- Notifications: written by the system, read by one user.
-- ---------------------------------------------------------------------------

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.notification_kind not null default 'booking',
  title text not null,
  body text,
  entity_type text,
  entity_id text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
-- Drives the unread badge in the nav.
create index notifications_unread_idx on public.notifications (user_id)
  where read_at is null;

-- ---------------------------------------------------------------------------
-- Reminders: created by the pet parent (vaccines, meals, walks).
-- ---------------------------------------------------------------------------

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pet_id uuid references public.pets (id) on delete cascade,
  kind public.reminder_kind not null default 'other',
  title text not null,
  due_at timestamptz not null,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create index reminders_owner_idx on public.reminders (owner_id, due_at);

-- ---------------------------------------------------------------------------
-- Partners: a referral directory the admin curates. Public read.
-- ---------------------------------------------------------------------------

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind public.partner_kind not null default 'other',
  rating numeric(2, 1) check (rating is null or (rating >= 0 and rating <= 5)),
  phone text,
  address text,
  city text,
  website text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index partners_active_idx on public.partners (is_active, kind, name);

create trigger partners_touch_updated_at
  before update on public.partners
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Notifications are generated, not typed in.
-- ---------------------------------------------------------------------------

-- Tell the people involved when a booking moves. Runs as SECURITY DEFINER
-- because the customer must be notified about an update the *provider* made,
-- and vice versa — neither can insert onto the other's notification list.
create or replace function public.notify_booking_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _service_label text;
  _provider_name text;
begin
  _service_label := case new.service
    when 'pet_taxi' then 'pet taxi'
    when 'grooming' then 'grooming'
    when 'sitting'  then 'pet sitting'
  end;

  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (
      new.customer_id,
      'booking',
      'Booking requested 🐾',
      'We are finding a pro for your ' || _service_label || ' booking (' || new.ref || ').',
      'booking',
      new.id::text
    );
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  select full_name into _provider_name from public.profiles where id = new.provider_id;

  if new.status = 'accepted' then
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (
      new.customer_id,
      'booking',
      'Your booking is confirmed! 🎉',
      coalesce(_provider_name, 'A pro') || ' accepted your ' || _service_label ||
        ' booking (' || new.ref || ').',
      'booking',
      new.id::text
    );

  elsif new.status = 'in_progress' then
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (
      new.customer_id,
      'booking',
      'Your pro is on the way',
      coalesce(_provider_name, 'Your pro') || ' has started your ' || _service_label ||
        ' booking (' || new.ref || ').',
      'booking',
      new.id::text
    );

  elsif new.status = 'completed' then
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (
      new.customer_id,
      'booking',
      'All done! 🐶',
      'Your ' || _service_label || ' booking (' || new.ref || ') is complete. Hope it went well!',
      'booking',
      new.id::text
    );

  elsif new.status = 'cancelled' then
    -- The customer cancelled; the person who loses work is the provider.
    if new.provider_id is not null then
      insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
      values (
        new.provider_id,
        'booking',
        'A job was cancelled',
        'The ' || _service_label || ' booking ' || new.ref || ' was cancelled by the customer.',
        'booking',
        new.id::text
      );
    end if;

  elsif new.status = 'pending' and old.status = 'declined' then
    -- update_booking_status() flips declined straight back to pending, so this
    -- is the "returned to the pool" case.
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (
      new.customer_id,
      'booking',
      'Looking for another pro',
      'Your ' || _service_label || ' booking (' || new.ref ||
        ') is back with our pros — someone will pick it up shortly.',
      'booking',
      new.id::text
    );
  end if;

  return new;
end;
$$;

create trigger bookings_notify
  after insert or update on public.bookings
  for each row execute function public.notify_booking_change();

-- Tell a provider the outcome of their application.
create or replace function public.notify_role_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'approved' then
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (
      new.user_id,
      'account',
      'You are approved! 🎉',
      'Your application was approved. Your job board is open — head to the provider desk.',
      'user_role',
      new.user_id::text
    );
  elsif new.status = 'rejected' then
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (
      new.user_id,
      'account',
      'About your application',
      'We could not approve your provider application at this time. You can still use ' ||
        'My Friend as a pet parent.',
      'user_role',
      new.user_id::text
    );
  end if;

  return new;
end;
$$;

create trigger user_roles_notify
  after update on public.user_roles
  for each row execute function public.notify_role_decision();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.notifications enable row level security;
alter table public.reminders enable row level security;
alter table public.partners enable row level security;

-- Notifications: read and mark-read your own. No client INSERT policy at all —
-- every notification is written by a trigger, so nobody can fabricate one.
create policy "notifications: read own"
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid());

create policy "notifications: mark own read"
  on public.notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "notifications: delete own"
  on public.notifications for delete
  to authenticated
  using (user_id = auth.uid());

create policy "notifications: admin reads all"
  on public.notifications for select
  to authenticated
  using (public.is_admin());

-- Reminders: entirely the owner's business.
create policy "reminders: owner manages own"
  on public.reminders for all
  to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and (pet_id is null or exists (
      select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid()
    ))
  );

create policy "reminders: admin reads all"
  on public.reminders for select
  to authenticated
  using (public.is_admin());

-- Partners: the directory is public. `anon` is included deliberately — the
-- landing page renders it for logged-out visitors. Only active ones are exposed;
-- an admin de-activating a partner takes them off the public site immediately.
create policy "partners: anyone reads active"
  on public.partners for select
  to anon, authenticated
  using (is_active);

create policy "partners: admin reads all"
  on public.partners for select
  to authenticated
  using (public.is_admin());

create policy "partners: admin writes"
  on public.partners for insert
  to authenticated
  with check (public.is_admin());

create policy "partners: admin updates"
  on public.partners for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "partners: admin deletes"
  on public.partners for delete
  to authenticated
  using (public.is_admin());

-- Seed the directory with the six partners the landing page used to hardcode, so
-- the public site is not empty on day one. The admin can edit or remove them.
insert into public.partners (name, kind, rating, city, phone, description) values
  ('Happy Tails Vet Clinic', 'veterinarian', 4.9, null, '1-800-555-0142', 'Full-service veterinary care with same-week appointments.'),
  ('Pawsome Grooming Co.',   'salon',        4.8, null, '1-800-555-0187', 'Bathing, trims and nail care for dogs and cats.'),
  ('Good Dog Academy',       'trainer',      4.9, null, '1-800-555-0119', 'Puppy classes and one-to-one behaviour training.'),
  ('The Pet Pantry',         'store',        4.7, null, '1-800-555-0165', 'Food, toys and supplies, with local delivery.'),
  ('Whisker Wellness',       'veterinarian', 4.8, null, '1-800-555-0173', 'Cat-only clinic with a calm, quiet waiting room.'),
  ('Bark & Bath',            'salon',        4.6, null, '1-800-555-0198', 'Walk-in washes and quick tidy-ups.');
