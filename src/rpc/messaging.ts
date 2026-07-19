import { createServerFn } from "@tanstack/react-start";

import { getSupabaseAdminClient, hasAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "./guards";
import type { MessageChannel, MessageStatus } from "@/lib/domain";

export type OutboxRow = {
  id: string;
  booking_id: string | null;
  user_id: string | null;
  to_phone: string | null;
  channel: MessageChannel;
  body: string;
  status: MessageStatus;
  provider_response: string | null;
  created_at: string;
  sent_at: string | null;
};

/**
 * Send queued booking messages. Uses the service-role client to read/update the
 * outbox (RLS otherwise hides it from everyone but admins on read, and nobody on
 * write). Real sending turns on when a provider token is present; otherwise each
 * message is marked 'simulated' so the pipeline is exercised end to end and the
 * admin log shows exactly what would have gone out.
 *
 * Best-effort and safe to call fire-and-forget after a booking: any throw is
 * swallowed by the caller.
 */
export async function flushOutboxInternal(): Promise<{ processed: number }> {
  if (!hasAdminClient()) return { processed: 0 };
  const admin = getSupabaseAdminClient();

  const { data: queued } = await admin
    .from("messages_outbox")
    .select("id, to_phone, channel, body")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(50);

  if (!queued || queued.length === 0) return { processed: 0 };

  const whatsappToken = process.env.WHATSAPP_TOKEN;
  const whatsappPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_FROM;

  let processed = 0;
  for (const msg of queued) {
    // Atomic claim: stamp sent_at while it's still null. Only one concurrent
    // flush wins the claim, so a message is never sent twice even if two flushes
    // overlap. A row that stays claimed-but-queued (crash mid-send) simply isn't
    // retried automatically — visible in the admin log rather than double-sent.
    const { data: claimed } = await admin
      .from("messages_outbox")
      .update({ sent_at: new Date().toISOString() })
      .eq("id", msg.id)
      .eq("status", "queued")
      .is("sent_at", null)
      .select("id");
    if (!claimed || claimed.length === 0) continue;

    let status: MessageStatus = "simulated";
    let response = "Simulated — no messaging provider configured.";

    try {
      if (whatsappToken && whatsappPhoneId && msg.to_phone) {
        const r = await fetch(`https://graph.facebook.com/v21.0/${whatsappPhoneId}/messages`, {
          method: "POST",
          headers: { Authorization: `Bearer ${whatsappToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: (msg.to_phone as string).replace(/[^\d]/g, ""),
            type: "text",
            text: { body: msg.body },
          }),
        });
        response = (await r.text()).slice(0, 500);
        status = r.ok ? "sent" : "failed";
      } else if (twilioSid && twilioToken && twilioFrom && msg.to_phone) {
        const r = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          {
            method: "POST",
            headers: {
              Authorization: "Basic " + btoa(`${twilioSid}:${twilioToken}`),
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
              To: msg.to_phone as string,
              From: twilioFrom,
              Body: msg.body,
            }),
          },
        );
        response = (await r.text()).slice(0, 500);
        status = r.ok ? "sent" : "failed";
      }
    } catch (e) {
      status = "failed";
      response = e instanceof Error ? e.message : "send error";
    }

    await admin
      .from("messages_outbox")
      .update({ status, provider_response: response, sent_at: new Date().toISOString() })
      .eq("id", msg.id);
    processed += 1;
  }

  return { processed };
}

/** Admin: flush the queue on demand (retry / send now). */
export const flushOutbox = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  try {
    const { processed } = await flushOutboxInternal();
    return { ok: true as const, processed };
  } catch (e) {
    return { ok: false as const, message: e instanceof Error ? e.message : "Flush failed." };
  }
});

/** Admin: the message log. */
export const listOutbox = createServerFn({ method: "GET" }).handler(
  async (): Promise<OutboxRow[]> => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from("messages_outbox")
      .select(
        "id, booking_id, user_id, to_phone, channel, body, status, provider_response, created_at, sent_at",
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as OutboxRow[];
  },
);
