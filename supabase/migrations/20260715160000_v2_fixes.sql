-- Fixes for issues found in v2 QA.

-- ---------------------------------------------------------------------------
-- 1. Operators need to see who they're chatting with. chat_overview is a
--    security_invoker view, so it needs the caller to be able to read profiles.
--    Add an operator SELECT policy (admins already covered).
-- ---------------------------------------------------------------------------
create policy "profiles: operator reads all"
  on public.profiles for select
  to authenticated
  using (public.is_operator());

-- ---------------------------------------------------------------------------
-- 2. user_overview collapsed each user to one "primary" role with a stale
--    ranking that omitted super_admin, operator and the new provider roles, so
--    e.g. a super_admin who is also a customer showed as a pet parent. Rank all
--    roles the same way the app's primaryRole() does.
-- ---------------------------------------------------------------------------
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
    when ur.role = 'super_admin' and ur.status = 'approved' then 0
    when ur.role = 'admin' and ur.status = 'approved' then 1
    when ur.role = 'operator' and ur.status = 'approved' then 2
    when ur.role in ('pet_taxi_driver','pet_groomer','pet_sitter','pet_walker',
                     'pet_trainer','veterinarian','vet_clinic') and ur.status = 'approved' then 3
    when ur.role in ('pet_taxi_driver','pet_groomer','pet_sitter','pet_walker',
                     'pet_trainer','veterinarian','vet_clinic') then 4  -- pending provider
    when ur.role = 'customer' then 5
    else 6
  end;

-- ---------------------------------------------------------------------------
-- 3. A partner can apply for several roles, but the collapsed user_overview
--    only surfaced one for approval. This per-application view exposes every
--    pending provider role with the applicant's details, so each is approvable.
-- ---------------------------------------------------------------------------
-- Shaped like user_overview (one row per pending provider role) so the admin
-- approvals UI consumes it unchanged.
create or replace view public.pending_applications
with (security_invoker = on) as
select
  ur.user_id as id,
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
from public.user_roles ur
join public.profiles p on p.id = ur.user_id
where ur.status = 'pending'
  and ur.role in ('pet_taxi_driver','pet_groomer','pet_sitter','pet_walker',
                  'pet_trainer','veterinarian','vet_clinic');

grant select on public.pending_applications to authenticated;

-- Every role a user holds, for the admin detail page (so it can offer approve /
-- reject per pending application).
create or replace function public.user_roles_for(_user_id uuid)
returns table (role public.app_role, status public.role_status, approved_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select ur.role, ur.status, ur.approved_at
  from public.user_roles ur
  where ur.user_id = _user_id
    and (public.is_admin() or ur.user_id = auth.uid());
$$;

grant execute on function public.user_roles_for(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Inventory: reserve stock when the order is created (with a row lock) rather
--    than at payment, so two people can't both buy the last unit. Stock is
--    restored if the order is cancelled or refunded.
-- ---------------------------------------------------------------------------
create or replace function public.create_order(
  _items jsonb,
  _fulfillment public.fulfillment_method,
  _address text default null,
  _phone text default null,
  _notes text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  _order public.orders;
  _item jsonb;
  _pid uuid;
  _qty int;
  _prod public.products;
  _subtotal int := 0;
  _currency text := 'usd';
begin
  if auth.uid() is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if _fulfillment = 'delivery' and coalesce(trim(_address), '') = '' then
    raise exception 'Delivery needs an address' using errcode = 'check_violation';
  end if;
  if _items is null or jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 then
    raise exception 'Your cart is empty' using errcode = 'check_violation';
  end if;

  insert into public.orders (customer_id, fulfillment, address, phone, notes, status)
  values (auth.uid(), _fulfillment, nullif(trim(_address), ''), nullif(trim(_phone), ''),
          nullif(trim(_notes), ''), 'pending_payment')
  returning * into _order;

  for _item in select * from jsonb_array_elements(_items)
  loop
    _pid := (_item ->> 'product_id')::uuid;
    _qty := greatest((_item ->> 'quantity')::int, 1);

    -- Lock the product row so concurrent checkouts serialize on it.
    select * into _prod from public.products where id = _pid and is_active for update;
    if _prod.id is null then
      raise exception 'A product in your cart is no longer available' using errcode = 'no_data_found';
    end if;
    if _prod.stock < _qty then
      raise exception 'Not enough stock for %', _prod.name using errcode = 'check_violation';
    end if;

    -- Reserve now.
    update public.products set stock = stock - _qty where id = _pid;

    insert into public.order_items (order_id, product_id, name_snapshot, unit_price_cents, quantity)
    values (_order.id, _prod.id, _prod.name, _prod.price_cents, _qty);

    _subtotal := _subtotal + _prod.price_cents * _qty;
    _currency := _prod.currency;
  end loop;

  update public.orders set subtotal_cents = _subtotal, currency = _currency
   where id = _order.id
  returning * into _order;

  insert into public.activity_events (user_id, event_type, entity_type, entity_id, metadata)
  values (auth.uid(), 'order_created', 'order', _order.id::text,
          jsonb_build_object('ref', _order.ref, 'subtotal_cents', _subtotal, 'fulfillment', _fulfillment));

  return _order;
end;
$$;

-- Stock is reserved at create_order now, so paying just marks it paid.
create or replace function public.mark_order_paid(_order_id uuid, _payment_intent text default null)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  _order public.orders;
begin
  select * into _order from public.orders where id = _order_id;
  if _order.id is null then
    raise exception 'Order not found' using errcode = 'no_data_found';
  end if;
  if _order.status <> 'pending_payment' then
    return _order;  -- idempotent
  end if;

  update public.orders
     set status = 'paid', paid_at = now(),
         stripe_payment_intent = coalesce(_payment_intent, stripe_payment_intent)
   where id = _order_id
  returning * into _order;

  insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
  values (_order.customer_id, 'account', 'Order confirmed 🛍️',
          'We received your payment for order ' || _order.ref || '. We''ll get it ready!',
          'order', _order.id::text);
  insert into public.activity_events (user_id, event_type, entity_type, entity_id, metadata)
  values (_order.customer_id, 'order_paid', 'order', _order.id::text,
          jsonb_build_object('ref', _order.ref, 'amount_cents', _order.subtotal_cents));

  return _order;
end;
$$;

-- Give reserved stock back to the shelf.
create or replace function public.restore_order_stock(_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _it record;
begin
  for _it in select * from public.order_items where order_id = _order_id and product_id is not null
  loop
    update public.products set stock = stock + _it.quantity where id = _it.product_id;
  end loop;
end;
$$;

-- A customer can cancel their own order while it's still awaiting payment
-- (abandoned Stripe checkout). Restores the reserved stock.
create or replace function public.cancel_my_order(_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  _order public.orders;
begin
  select * into _order from public.orders where id = _order_id;
  if _order.id is null or _order.customer_id <> auth.uid() then
    raise exception 'Order not found' using errcode = 'no_data_found';
  end if;
  if _order.status <> 'pending_payment' then
    raise exception 'Only unpaid orders can be cancelled here' using errcode = 'check_violation';
  end if;

  perform public.restore_order_stock(_order_id);
  update public.orders set status = 'cancelled', cancelled_at = now()
   where id = _order_id
  returning * into _order;
  return _order;
end;
$$;

grant execute on function public.cancel_my_order(uuid) to authenticated;

-- Admin transitions: restore stock when cancelling or refunding a live order.
create or replace function public.admin_set_order_status(_order_id uuid, _status public.order_status)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  _order public.orders;
  _old public.order_status;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;

  select status into _old from public.orders where id = _order_id;

  -- Return stock to shelf when a still-reserved order is cancelled/refunded.
  if _status in ('cancelled','refunded') and _old not in ('cancelled','refunded') then
    perform public.restore_order_stock(_order_id);
  end if;

  update public.orders
     set status = _status,
         completed_at = case when _status = 'completed' then now() else completed_at end,
         cancelled_at = case when _status = 'cancelled' then now() else cancelled_at end
   where id = _order_id
  returning * into _order;

  insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
  values (_order.customer_id, 'account', 'Order update',
          'Your order ' || _order.ref || ' is now: ' || _status::text || '.',
          'order', _order.id::text);

  return _order;
end;
$$;
