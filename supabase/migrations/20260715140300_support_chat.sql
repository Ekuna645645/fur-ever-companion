-- Web support chat. Any signed-in user can open a conversation; operators (an
-- admin-granted role) and admins answer from a console. Realtime is enabled so
-- both sides see messages appear live; RLS still filters what each side receives.

create type public.chat_status as enum ('open', 'closed');

create table public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  subject text,
  status public.chat_status not null default 'open',
  assigned_operator_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create index chat_conversations_customer_idx on public.chat_conversations (customer_id, last_message_at desc);
create index chat_conversations_status_idx on public.chat_conversations (status, last_message_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index chat_messages_conversation_idx on public.chat_messages (conversation_id, created_at);

-- Resolve the customer's name for the operator console.
create or replace view public.chat_overview
with (security_invoker = on) as
select
  c.*,
  p.full_name as customer_name,
  p.email     as customer_email,
  op.full_name as operator_name,
  (select count(*) from public.chat_messages m where m.conversation_id = c.id) as message_count
from public.chat_conversations c
left join public.profiles p  on p.id = c.customer_id
left join public.profiles op on op.id = c.assigned_operator_id;

-- Bump the conversation and nudge the customer when an agent replies.
create or replace function public.on_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _conv public.chat_conversations;
begin
  select * into _conv from public.chat_conversations where id = new.conversation_id;

  update public.chat_conversations
     set last_message_at = new.created_at,
         updated_at = new.created_at,
         status = 'open'
   where id = new.conversation_id;

  -- If an agent (not the conversation's customer) replied, notify the customer.
  if new.sender_id <> _conv.customer_id then
    insert into public.notifications (user_id, kind, title, body, entity_type, entity_id)
    values (_conv.customer_id, 'account', 'New reply from support 💬',
            left(new.body, 140), 'chat', new.conversation_id::text);
  end if;

  return new;
end;
$$;

create trigger chat_messages_after_insert
  after insert on public.chat_messages
  for each row execute function public.on_chat_message();

-- Operators can pick up / hand back / close a conversation.
create or replace function public.assign_conversation(_conversation_id uuid, _close boolean default false)
returns public.chat_conversations
language plpgsql
security definer
set search_path = public
as $$
declare
  _conv public.chat_conversations;
begin
  if not public.is_operator() then
    raise exception 'Operators only' using errcode = '42501';
  end if;

  update public.chat_conversations
     set assigned_operator_id = auth.uid(),
         status = case when _close then 'closed' else 'open' end,
         updated_at = now()
   where id = _conversation_id
  returning * into _conv;

  return _conv;
end;
$$;

grant execute on function public.assign_conversation(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;

create policy "chat_conv: owner reads own"
  on public.chat_conversations for select to authenticated using (customer_id = auth.uid());
create policy "chat_conv: agents read all"
  on public.chat_conversations for select to authenticated using (public.is_operator());
create policy "chat_conv: owner creates own"
  on public.chat_conversations for insert to authenticated with check (customer_id = auth.uid());
-- Owners may close their own thread; agents may update any (assign handled by fn).
create policy "chat_conv: owner updates own"
  on public.chat_conversations for update to authenticated
  using (customer_id = auth.uid()) with check (customer_id = auth.uid());
create policy "chat_conv: agents update all"
  on public.chat_conversations for update to authenticated
  using (public.is_operator()) with check (public.is_operator());

create policy "chat_msg: visible with conversation"
  on public.chat_messages for select to authenticated using (
    exists (select 1 from public.chat_conversations c
            where c.id = chat_messages.conversation_id
              and (c.customer_id = auth.uid() or public.is_operator()))
  );

-- You can post as yourself, into a conversation you're party to (its customer,
-- or any agent).
create policy "chat_msg: participants post"
  on public.chat_messages for insert to authenticated with check (
    sender_id = auth.uid()
    and exists (select 1 from public.chat_conversations c
                where c.id = chat_messages.conversation_id
                  and (c.customer_id = auth.uid() or public.is_operator()))
  );

-- Realtime so both sides see messages as they arrive (RLS still applies to the
-- stream, so each client only receives rows it may read).
alter publication supabase_realtime add table public.chat_messages;
alter publication supabase_realtime add table public.chat_conversations;
