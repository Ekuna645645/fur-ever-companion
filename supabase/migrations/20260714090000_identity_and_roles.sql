-- Identity, roles and RBAC primitives for My Friend.
--
-- Roles are stored in their own table rather than as a column on `profiles`.
-- A user is allowed to update their own profile, so a `role` column there would
-- let anyone grant themselves admin with a single UPDATE. Keeping roles in a
-- table that users cannot write to closes that hole.

create type public.app_role as enum (
  'admin',
  'customer',
  'pet_taxi_driver',
  'pet_groomer',
  'pet_sitter'
);

create type public.role_status as enum ('pending', 'approved', 'rejected');

create type public.service_type as enum ('pet_taxi', 'grooming', 'sitting');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  phone text,
  city text,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  status public.role_status not null default 'pending',
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create index user_roles_user_id_idx on public.user_roles (user_id);
create index user_roles_lookup_idx on public.user_roles (role, status);

-- SECURITY DEFINER so it bypasses RLS on user_roles. Without this, a policy on
-- user_roles that itself queries user_roles would recurse infinitely.
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = _user_id
      and role = _role
      and status = 'approved'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin');
$$;

-- Which provider role is allowed to serve a given service.
create or replace function public.role_for_service(_service public.service_type)
returns public.app_role
language sql
immutable
as $$
  select case _service
    when 'pet_taxi' then 'pet_taxi_driver'::public.app_role
    when 'grooming' then 'pet_groomer'::public.app_role
    when 'sitting'  then 'pet_sitter'::public.app_role
  end;
$$;

-- True when the caller is an approved provider for this service type.
create or replace function public.is_provider_for(_service public.service_type)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), public.role_for_service(_service));
$$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create policy "profiles: read own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles: admin reads all"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

create policy "profiles: update own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles: admin updates all"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "user_roles: read own"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid());

create policy "user_roles: admin reads all"
  on public.user_roles for select
  to authenticated
  using (public.is_admin());

-- Only admins may hand out or revoke roles. Signup goes through a
-- SECURITY DEFINER trigger, which bypasses these policies.
create policy "user_roles: admin writes"
  on public.user_roles for insert
  to authenticated
  with check (public.is_admin());

create policy "user_roles: admin updates"
  on public.user_roles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "user_roles: admin deletes"
  on public.user_roles for delete
  to authenticated
  using (public.is_admin());

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();
