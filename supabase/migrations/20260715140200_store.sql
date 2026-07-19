-- The pet store: admin-managed products, customer orders, Stripe-backed payment.
--
-- Product text carries optional Georgian/Russian translations alongside the
-- default (English); the app falls back to the default when a translation is
-- missing. Prices are always read from this table server-side at checkout — the
-- client never gets to name its own price.

create type public.product_category as enum (
  'toy', 'treat', 'medicine', 'accessory', 'cage', 'decoration', 'food', 'other'
);

create type public.order_status as enum (
  'pending_payment', -- created, awaiting Stripe confirmation
  'paid',            -- Stripe confirmed payment
  'fulfilling',      -- admin is preparing it
  'ready',           -- ready for pickup / out for delivery
  'completed',       -- handed over
  'cancelled',
  'refunded'
);

create type public.fulfillment_method as enum ('delivery', 'pickup');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category public.product_category not null default 'other',
  name text not null,
  name_ka text,
  name_ru text,
  description text,
  description_ka text,
  description_ru text,
  price_cents int not null check (price_cents >= 0),
  currency text not null default 'usd',
  stock int not null default 0 check (stock >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_active_idx on public.products (is_active, category, name);

create trigger products_touch_updated_at
  before update on public.products
  for each row execute function public.touch_updated_at();

create or replace function public.generate_order_ref()
returns text
language sql
volatile
as $$
  select 'MF-O-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
$$;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default public.generate_order_ref(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  status public.order_status not null default 'pending_payment',
  fulfillment public.fulfillment_method not null default 'pickup',
  address text,       -- required for delivery, enforced in create_order()
  phone text,
  notes text,
  subtotal_cents int not null default 0 check (subtotal_cents >= 0),
  currency text not null default 'usd',
  stripe_session_id text,
  stripe_payment_intent text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz
);

create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_session_idx on public.orders (stripe_session_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name_snapshot text not null,   -- the product name at purchase time
  unit_price_cents int not null check (unit_price_cents >= 0),
  quantity int not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create index order_items_order_idx on public.order_items (order_id);

-- Admin read model with the customer resolved and item count/qty rolled up.
create or replace view public.order_overview
with (security_invoker = on) as
select
  o.*,
  p.full_name as customer_name,
  p.email     as customer_email,
  (select count(*) from public.order_items i where i.order_id = o.id) as item_count,
  (select coalesce(sum(i.quantity), 0) from public.order_items i where i.order_id = o.id) as total_qty
from public.orders o
left join public.profiles p on p.id = o.customer_id;

-- ---------------------------------------------------------------------------
-- Checkout: build the order from a cart, pricing every line from the products
-- table so the amount charged is authoritative. Returns the created order.
-- ---------------------------------------------------------------------------
create or replace function public.create_order(
  _items jsonb,          -- [{ "product_id": uuid, "quantity": int }, ...]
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

    select * into _prod from public.products where id = _pid and is_active;
    if _prod.id is null then
      raise exception 'A product in your cart is no longer available' using errcode = 'no_data_found';
    end if;
    if _prod.stock < _qty then
      raise exception 'Not enough stock for %', _prod.name using errcode = 'check_violation';
    end if;

    insert into public.order_items (order_id, product_id, name_snapshot, unit_price_cents, quantity)
    values (_order.id, _prod.id, _prod.name, _prod.price_cents, _qty);

    _subtotal := _subtotal + _prod.price_cents * _qty;
    _currency := _prod.currency;
  end loop;

  update public.orders
     set subtotal_cents = _subtotal, currency = _currency
   where id = _order.id
  returning * into _order;

  insert into public.activity_events (user_id, event_type, entity_type, entity_id, metadata)
  values (auth.uid(), 'order_created', 'order', _order.id::text,
          jsonb_build_object('ref', _order.ref, 'subtotal_cents', _subtotal, 'fulfillment', _fulfillment));

  return _order;
end;
$$;

-- Attach the Stripe session id once the checkout session is created app-side.
create or replace function public.attach_order_session(_order_id uuid, _session_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.orders
     set stripe_session_id = _session_id
   where id = _order_id and customer_id = auth.uid() and status = 'pending_payment';
end;
$$;

-- Mark an order paid + decrement stock, atomically. Restricted to the service
-- role: the app calls this only AFTER verifying the Stripe session server-side,
-- so a customer cannot mark their own order paid without paying.
create or replace function public.mark_order_paid(_order_id uuid, _payment_intent text default null)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  _order public.orders;
  _it record;
begin
  select * into _order from public.orders where id = _order_id;
  if _order.id is null then
    raise exception 'Order not found' using errcode = 'no_data_found';
  end if;

  -- Idempotent: a second confirmation (e.g. refresh) is a no-op.
  if _order.status <> 'pending_payment' then
    return _order;
  end if;

  for _it in select * from public.order_items where order_id = _order_id and product_id is not null
  loop
    update public.products
       set stock = greatest(stock - _it.quantity, 0)
     where id = _it.product_id;
  end loop;

  update public.orders
     set status = 'paid', paid_at = now(), stripe_payment_intent = coalesce(_payment_intent, stripe_payment_intent)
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

revoke all on function public.mark_order_paid(uuid, text) from public, anon, authenticated;

-- Admin fulfillment transitions.
create or replace function public.admin_set_order_status(_order_id uuid, _status public.order_status)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  _order public.orders;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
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

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "products: anyone reads active"
  on public.products for select to anon, authenticated using (is_active);
create policy "products: admin reads all"
  on public.products for select to authenticated using (public.is_admin());
create policy "products: admin writes"
  on public.products for insert to authenticated with check (public.is_admin());
create policy "products: admin updates"
  on public.products for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "products: admin deletes"
  on public.products for delete to authenticated using (public.is_admin());

-- Orders: customers see their own; admins see all. Writes go through the
-- functions above, so there is no direct UPDATE policy for customers.
create policy "orders: customer reads own"
  on public.orders for select to authenticated using (customer_id = auth.uid());
create policy "orders: admin reads all"
  on public.orders for select to authenticated using (public.is_admin());

create policy "order_items: visible with the order"
  on public.order_items for select to authenticated using (
    exists (select 1 from public.orders o
            where o.id = order_items.order_id
              and (o.customer_id = auth.uid() or public.is_admin()))
  );
