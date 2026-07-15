-- Super-admin health console.
--
-- A super admin is an admin with one extra power: read-only visibility into the
-- database and platform internals (size, connections, cache, auth totals). All
-- of it comes from Postgres system views through SECURITY DEFINER functions that
-- re-check super-admin membership themselves — the app guards are convenience,
-- these checks are the boundary.

-- True when the caller is an approved super admin.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'super_admin');
$$;

-- A super admin should also pass every existing admin check (they see the whole
-- admin panel), so fold super_admin into is_admin(). Every RLS policy that calls
-- is_admin() now accepts super admins too.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin')
      or public.has_role(auth.uid(), 'super_admin');
$$;

-- Signup must never mint a super admin, no matter what the client sends. The
-- original trigger already downgraded 'admin'; extend it to 'super_admin'.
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

  begin
    _role := coalesce(_requested, 'customer')::public.app_role;
  exception when invalid_text_representation then
    _role := 'customer';
  end;

  -- Privileged roles are granted out of band, never chosen at signup.
  if _role in ('admin', 'super_admin') then
    _role := 'customer';
  end if;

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

-- ---------------------------------------------------------------------------
-- Health readouts. Each one re-checks super-admin, so execute can be granted to
-- authenticated without exposing anything: a non-super-admin call just raises.
-- search_path includes pg_catalog so the system views resolve.
-- ---------------------------------------------------------------------------

-- Database + connection snapshot.
create or replace function public.health_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  _db oid := (select oid from pg_database where datname = current_database());
  _size bigint := pg_database_size(current_database());
  _result jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Super admins only' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'postgres_version', current_setting('server_version'),
    'db_size_bytes', _size,
    'db_size_pretty', pg_size_pretty(_size),
    'connections_active', (select count(*) from pg_stat_activity where datid = _db),
    'connections_max', current_setting('max_connections')::int,
    'cache_hit_ratio', (
      select round(sum(blks_hit) * 100.0 / nullif(sum(blks_hit) + sum(blks_read), 0), 2)
      from pg_stat_database where datid = _db
    ),
    'commits', (select xact_commit from pg_stat_database where datid = _db),
    'rollbacks', (select xact_rollback from pg_stat_database where datid = _db),
    'uptime_seconds', floor(extract(epoch from now() - pg_postmaster_start_time()))::bigint,
    'checked_at', now()
  )
  into _result;

  return _result;
end;
$$;

-- App-level counts: users, bookings, activity, plus a best-effort storage total.
create or replace function public.health_app()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  _result jsonb;
  _storage_objects bigint;
  _storage_bytes bigint;
begin
  if not public.is_super_admin() then
    raise exception 'Super admins only' using errcode = '42501';
  end if;

  -- Storage lives in another schema whose grants can differ between projects,
  -- so treat it as optional rather than letting it fail the whole readout.
  begin
    select count(*), coalesce(sum((metadata ->> 'size')::bigint), 0)
    into _storage_objects, _storage_bytes
    from storage.objects;
  exception when others then
    _storage_objects := null;
    _storage_bytes := null;
  end;

  select jsonb_build_object(
    'users_total', (select count(*) from auth.users),
    'users_confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
    'users_new_24h', (select count(*) from auth.users where created_at > now() - interval '24 hours'),
    'bookings_total', (select count(*) from public.bookings),
    'bookings_pending', (select count(*) from public.bookings where status = 'pending'),
    'bookings_completed', (select count(*) from public.bookings where status = 'completed'),
    'providers_pending', (
      select count(*) from public.user_roles
      where status = 'pending' and role in ('pet_taxi_driver', 'pet_groomer', 'pet_sitter')
    ),
    'activity_total', (select count(*) from public.activity_events),
    'notifications_total', (select count(*) from public.notifications),
    'storage_objects', _storage_objects,
    'storage_bytes', _storage_bytes,
    'checked_at', now()
  )
  into _result;

  return _result;
end;
$$;

-- Per-table size and row estimates — the "what's eating the disk" view.
create or replace function public.health_tables()
returns table (
  name text,
  rows_estimate bigint,
  total_bytes bigint,
  total_pretty text
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Super admins only' using errcode = '42501';
  end if;

  return query
    select
      c.relname::text,
      greatest(c.reltuples, 0)::bigint,
      pg_total_relation_size(c.oid),
      pg_size_pretty(pg_total_relation_size(c.oid))
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
    order by pg_total_relation_size(c.oid) desc
    limit 25;
end;
$$;

-- Health functions guard themselves, so it is safe to let any signed-in user
-- call them — the guard raises for non-super-admins.
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.health_overview() to authenticated;
grant execute on function public.health_app() to authenticated;
grant execute on function public.health_tables() to authenticated;

-- ---------------------------------------------------------------------------
-- Bootstrap a super admin. Like promote_to_admin, this is granted out of band:
-- run it once from the Supabase SQL editor.
--
--   select public.promote_to_super_admin('you@example.com');
--
-- It is revoked from every client role, so only the service role / SQL editor
-- can call it.
-- ---------------------------------------------------------------------------
create or replace function public.promote_to_super_admin(_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _user_id uuid;
begin
  select id into _user_id from auth.users where lower(email) = lower(_email);

  if _user_id is null then
    raise exception 'No user with email %. Have them sign up first.', _email;
  end if;

  insert into public.user_roles (user_id, role, status, approved_at)
  values (_user_id, 'super_admin', 'approved', now())
  on conflict (user_id, role)
  do update set status = 'approved', approved_at = now();
end;
$$;

revoke all on function public.promote_to_super_admin(text) from public, anon, authenticated;
