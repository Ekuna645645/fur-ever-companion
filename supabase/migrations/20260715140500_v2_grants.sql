-- Table/function privileges for the v2 tables. RLS still narrows every row;
-- these grants just open the tables to the API roles at all.

grant select, insert, update, delete on
  public.products, public.orders, public.order_items,
  public.chat_conversations, public.chat_messages, public.messages_outbox
  to authenticated;

grant select on public.order_overview, public.chat_overview to authenticated;

-- Logged-out visitors may read the product catalogue (the "anyone reads active"
-- policy limits them to active rows) — same as the partner directory.
grant select on public.products to anon;

-- Function execute grants (functions that guard themselves internally).
grant execute on function public.create_order(jsonb, public.fulfillment_method, text, text, text) to authenticated;
grant execute on function public.attach_order_session(uuid, text) to authenticated;
grant execute on function public.admin_set_order_status(uuid, public.order_status) to authenticated;
