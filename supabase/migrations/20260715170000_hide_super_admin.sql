-- Make super-admin accounts invisible in the admin UI: they don't show up in the
-- accounts list, and their stored name is cleared as a backstop for any surface
-- that joins on a name (e.g. the chat console's operator name).

-- Accounts list / user detail (user_overview): drop approved super admins.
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
where p.id not in (
  select ur2.user_id from public.user_roles ur2
  where ur2.role = 'super_admin' and ur2.status = 'approved'
)
order by
  p.id,
  case
    when ur.role = 'admin' and ur.status = 'approved' then 1
    when ur.role = 'operator' and ur.status = 'approved' then 2
    when ur.role in ('pet_taxi_driver','pet_groomer','pet_sitter','pet_walker',
                     'pet_trainer','veterinarian','vet_clinic') and ur.status = 'approved' then 3
    when ur.role in ('pet_taxi_driver','pet_groomer','pet_sitter','pet_walker',
                     'pet_trainer','veterinarian','vet_clinic') then 4
    when ur.role = 'customer' then 5
    else 6
  end;

-- Clear any super admin's stored name now…
update public.profiles
   set full_name = null
 where id in (select user_id from public.user_roles where role = 'super_admin');

-- …and keep it cleared whenever an account is promoted to super admin.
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

  -- A super admin is a hidden owner account; don't keep a personal name on it.
  update public.profiles set full_name = null where id = _user_id;
end;
$$;

revoke all on function public.promote_to_super_admin(text) from public, anon, authenticated;
