-- Wire the new roles/services into the existing helpers, and let a partner pick
-- several roles at signup.

-- Extend the service -> provider-role map.
create or replace function public.role_for_service(_service public.service_type)
returns public.app_role
language sql
immutable
as $$
  select case _service
    when 'pet_taxi'  then 'pet_taxi_driver'
    when 'grooming'  then 'pet_groomer'
    when 'sitting'   then 'pet_sitter'
    when 'walking'   then 'pet_walker'
    when 'training'  then 'pet_trainer'
    when 'vet_visit' then 'veterinarian'
    when 'clinic'    then 'vet_clinic'
  end::public.app_role;
$$;

-- Support-chat operators. Admins are operators too, so the chat console works
-- for both without a second grant.
create or replace function public.is_operator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'operator') or public.is_admin();
$$;

grant execute on function public.is_operator() to authenticated;

-- ---------------------------------------------------------------------------
-- Signup: a pet parent becomes a customer; a partner picks one or more provider
-- roles. The client sends either `role` (legacy single) or `roles` (a JSON array
-- of provider roles). Privileged roles are never self-assignable.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _roles_json jsonb := new.raw_user_meta_data -> 'roles';
  _single text := nullif(new.raw_user_meta_data ->> 'role', '');
  _r text;
  _role public.app_role;
  _status public.role_status;
  _inserted int := 0;
begin
  insert into public.profiles (id, email, full_name, phone, city)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    nullif(new.raw_user_meta_data ->> 'city', '')
  );

  -- Partner path: a JSON array of provider roles.
  if _roles_json is not null and jsonb_typeof(_roles_json) = 'array' then
    for _r in select jsonb_array_elements_text(_roles_json)
    loop
      begin
        _role := _r::public.app_role;
      exception when invalid_text_representation then
        continue;
      end;

      -- Only provider roles are choosable. Privileged and customer are ignored here.
      if _role not in ('pet_taxi_driver','pet_groomer','pet_sitter','pet_walker',
                       'pet_trainer','veterinarian','vet_clinic') then
        continue;
      end if;

      insert into public.user_roles (user_id, role, status)
      values (new.id, _role, 'pending')
      on conflict (user_id, role) do nothing;
      _inserted := _inserted + 1;
    end loop;
  end if;

  -- Pet-parent path, or a partner whose choices were all invalid: customer.
  if _inserted = 0 then
    begin
      _role := coalesce(_single, 'customer')::public.app_role;
    exception when invalid_text_representation then
      _role := 'customer';
    end;

    -- Privileged roles are granted out of band, never at signup.
    if _role in ('admin','super_admin','operator') then
      _role := 'customer';
    end if;

    _status := case when _role = 'customer' then 'approved' else 'pending' end;

    insert into public.user_roles (user_id, role, status)
    values (new.id, _role, _status)
    on conflict (user_id, role) do nothing;
  end if;

  insert into public.activity_events (user_id, event_type, metadata)
  values (
    new.id,
    'signup',
    jsonb_build_object('roles', coalesce(_roles_json, to_jsonb(coalesce(_single, 'customer'))))
  );

  return new;
end;
$$;
