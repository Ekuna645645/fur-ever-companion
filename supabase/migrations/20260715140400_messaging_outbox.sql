-- SMS/WhatsApp notifications for bookings.
--
-- Booking events enqueue a row here. A server-side flusher (see src/rpc) sends
-- each one through whatever provider is configured (WhatsApp Cloud API / Twilio),
-- or marks it 'simulated' when no provider token is set — so the pipeline works
-- end to end today and turns real the moment a token is added. Admins see the
-- whole log.

create type public.message_channel as enum ('sms', 'whatsapp');
create type public.message_status as enum ('queued', 'sent', 'failed', 'simulated', 'skipped');

create table public.messages_outbox (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  to_phone text,
  channel public.message_channel not null default 'whatsapp',
  body text not null,
  status public.message_status not null default 'queued',
  provider_response text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index messages_outbox_status_idx on public.messages_outbox (status, created_at);
create index messages_outbox_booking_idx on public.messages_outbox (booking_id);

-- Enqueue a message on the booking moments that matter to the customer.
create or replace function public.enqueue_booking_sms()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _phone text;
  _service_label text;
  _body text;
begin
  select phone into _phone from public.profiles where id = new.customer_id;

  _service_label := case new.service
    when 'pet_taxi'  then 'pet taxi'
    when 'grooming'  then 'grooming'
    when 'sitting'   then 'pet sitting'
    when 'walking'   then 'dog walking'
    when 'training'  then 'training'
    when 'vet_visit' then 'vet visit'
    when 'clinic'    then 'clinic visit'
  end;

  if tg_op = 'INSERT' then
    _body := 'My Friend: your ' || _service_label || ' booking ' || new.ref ||
             ' is received. We are finding a pro. 🐾';
  elsif new.status is distinct from old.status and new.status = 'accepted' then
    _body := 'My Friend: good news! Your ' || _service_label || ' booking ' || new.ref ||
             ' was accepted by a pro. 🎉';
  elsif new.status is distinct from old.status and new.status = 'completed' then
    _body := 'My Friend: your ' || _service_label || ' booking ' || new.ref ||
             ' is complete. Thank you! 🐶';
  else
    return new;  -- other transitions don't text the customer
  end if;

  insert into public.messages_outbox (booking_id, user_id, to_phone, channel, body, status)
  values (
    new.id, new.customer_id, _phone, 'whatsapp', _body,
    -- No phone on file => nothing to send.
    (case when coalesce(trim(_phone), '') = '' then 'skipped' else 'queued' end)::public.message_status
  );

  return new;
end;
$$;

create trigger bookings_enqueue_sms
  after insert or update on public.bookings
  for each row execute function public.enqueue_booking_sms();

alter table public.messages_outbox enable row level security;

-- Admin-only visibility. The flusher runs with the service role, which bypasses
-- RLS, so it needs no policy here.
create policy "outbox: admin reads all"
  on public.messages_outbox for select to authenticated using (public.is_admin());
