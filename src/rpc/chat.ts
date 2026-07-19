import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOperator, requireUser } from "./guards";
import type { ChatStatus } from "@/lib/domain";

export type ConversationRow = {
  id: string;
  customer_id: string;
  subject: string | null;
  status: ChatStatus;
  assigned_operator_id: string | null;
  created_at: string;
  last_message_at: string;
  customer_name?: string | null;
  customer_email?: string | null;
  operator_name?: string | null;
  message_count?: number;
};

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

const CONV_FIELDS =
  "id, customer_id, subject, status, assigned_operator_id, created_at, last_message_at";
const CONV_OVERVIEW = CONV_FIELDS + ", customer_name, customer_email, operator_name, message_count";

/** Open a conversation with a first message. Reuses an existing open one so a
 *  customer doesn't spawn a new thread every time they reopen the widget. */
export const startConversation = createServerFn({ method: "POST" })
  .validator(z.object({ body: z.string().min(1).max(4000), subject: z.string().optional() }))
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { data: existing } = await supabase
      .from("chat_conversations")
      .select("id")
      .eq("customer_id", user.id)
      .eq("status", "open")
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let conversationId = existing?.id as string | undefined;

    if (!conversationId) {
      const { data: conv, error } = await supabase
        .from("chat_conversations")
        .insert({ customer_id: user.id, subject: data.subject ?? null })
        .select("id")
        .single();
      if (error) return { ok: false as const, message: error.message };
      conversationId = conv.id as string;
    }

    const { error: msgErr } = await supabase
      .from("chat_messages")
      .insert({ conversation_id: conversationId, sender_id: user.id, body: data.body });
    if (msgErr) return { ok: false as const, message: msgErr.message };

    return { ok: true as const, conversationId };
  });

export const sendMessage = createServerFn({ method: "POST" })
  .validator(z.object({ conversationId: z.string().uuid(), body: z.string().min(1).max(4000) }))
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("chat_messages")
      .insert({ conversation_id: data.conversationId, sender_id: user.id, body: data.body });
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

/** The current user's own conversation (customers have at most a handful). */
export const listMyConversations = createServerFn({ method: "GET" }).handler(
  async (): Promise<ConversationRow[]> => {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase
      .from("chat_conversations")
      .select(CONV_FIELDS)
      .eq("customer_id", user.id)
      .order("last_message_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as ConversationRow[];
  },
);

export const getMessages = createServerFn({ method: "GET" })
  .validator(z.object({ conversationId: z.string().uuid() }))
  .handler(async ({ data }): Promise<MessageRow[]> => {
    const { supabase } = await requireUser();
    const { data: rows, error } = await supabase
      .from("chat_messages")
      .select("id, conversation_id, sender_id, body, created_at")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as MessageRow[];
  });

// --- Operator / admin console ----------------------------------------------

export const listConversations = createServerFn({ method: "GET" })
  .validator(z.object({ status: z.enum(["open", "closed", "all"]).optional() }).optional())
  .handler(async ({ data }): Promise<ConversationRow[]> => {
    const { supabase } = await requireOperator();
    let q = supabase.from("chat_overview").select(CONV_OVERVIEW);
    if (data?.status && data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q.order("last_message_at", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as ConversationRow[];
  });

export const assignConversation = createServerFn({ method: "POST" })
  .validator(z.object({ conversationId: z.string().uuid(), close: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireOperator();
    const { error } = await supabase.rpc("assign_conversation", {
      _conversation_id: data.conversationId,
      _close: data.close ?? false,
    });
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });
