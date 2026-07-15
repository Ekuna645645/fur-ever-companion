-- Read models for the admin panel.
--
-- security_invoker = on means these views run with the *caller's* permissions,
-- so the RLS policies on the underlying tables still apply. Without it a view
-- runs as its owner and would happily leak every user's data to anyone.

-- One row per user, not per role. A user can hold several roles (the admin who
-- is also a customer), so this collapses to a single "primary" role using the
-- same precedence as the app's session logic: admin, then an approved provider
-- role, then a pending provider application, then customer. Without the
-- collapse the admin appears twice in the accounts list, getAdminStats
-- double-counts, and getUserDetail's .maybeSingle() throws on any multi-role
-- account.
create or replace view public.user_overview
with (security_invoker = on) as
select distinct on (p.id)
  p.id,
  p.email,
  p.full_name,
  p.phone,
  p.city,
  p.avatar_url,
  p.created_at,
  p.last_seen_at,
  ur.role,
  ur.status as role_status,
  ur.approved_at,
  (select count(*) from public.bookings b where b.customer_id = p.id) as bookings_made,
  (select count(*) from public.bookings b where b.provider_id = p.id) as jobs_taken,
  (select count(*) from public.activity_events a where a.user_id = p.id) as activity_count,
  (select max(a.created_at) from public.activity_events a where a.user_id = p.id) as last_activity_at
from public.profiles p
left join public.user_roles ur on ur.user_id = p.id
order by
  p.id,
  case
    when ur.role = 'admin' and ur.status = 'approved' then 0
    when ur.role in ('pet_taxi_driver', 'pet_groomer', 'pet_sitter') and ur.status = 'approved' then 1
    when ur.role in ('pet_taxi_driver', 'pet_groomer', 'pet_sitter') then 2
    when ur.role = 'customer' then 3
    else 4
  end;

-- Bookings with the customer/provider/pet names already resolved, so the admin
-- table and the provider job cards don't each re-invent the joins.
create or replace view public.booking_overview
with (security_invoker = on) as
select
  b.id,
  b.ref,
  b.service,
  b.status,
  b.scheduled_for,
  b.address,
  b.dropoff_address,
  b.notes,
  b.price_cents,
  b.created_at,
  b.accepted_at,
  b.completed_at,
  b.customer_id,
  cp.full_name as customer_name,
  cp.email     as customer_email,
  cp.phone     as customer_phone,
  b.provider_id,
  pp.full_name as provider_name,
  pp.email     as provider_email,
  b.pet_id,
  pet.name     as pet_name,
  pet.species  as pet_species,
  pet.breed    as pet_breed,
  pet.age_years as pet_age_years,
  pet.notes    as pet_notes
from public.bookings b
left join public.profiles cp on cp.id = b.customer_id
left join public.profiles pp on pp.id = b.provider_id
left join public.pets pet    on pet.id = b.pet_id;

-- Bootstrap the first admin.
--
-- Admin is deliberately not self-assignable at signup, so it has to be granted
-- out of band exactly once. Run this from the Supabase SQL editor after the
-- account has signed up normally:
--
--   select public.promote_to_admin('you@example.com');
--
-- It is SECURITY DEFINER and checks nothing, so it is revoked from every client
-- role below — only the service role / SQL editor can call it.
create or replace function public.promote_to_admin(_email text)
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
  values (_user_id, 'admin', 'approved', now())
  on conflict (user_id, role)
  do update set status = 'approved', approved_at = now();
end;
$$;

revoke all on function public.promote_to_admin(text) from public, anon, authenticated;
