import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Records what a user did, for the admin's account-activity view.
 *
 * Deliberately best-effort: a failed write returns ok:false rather than
 * throwing, because analytics must never take a page down with it. The insert
 * policy on activity_events pins user_id to auth.uid(), so a caller cannot
 * forge events onto someone else's timeline even though this is unauthenticated
 * from the app's point of view.
 *
 * Only ever pass metadata the user themselves typed or chose. Do not log
 * passwords, tokens, or full form dumps.
 */
export const logActivity = createServerFn({ method: "POST" })
  .validator(
    z.object({
      eventType: z.string().min(1).max(64),
      entityType: z.string().max(64).optional(),
      entityId: z.string().max(64).optional(),
      path: z.string().max(512).optional(),
      metadata: z.record(z.unknown()).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Anonymous visitors are not tracked. There is nobody to attribute the
    // event to, and the RLS insert policy would reject it anyway.
    if (!user) return { ok: false as const };

    const { error } = await supabase.from("activity_events").insert({
      user_id: user.id,
      event_type: data.eventType,
      entity_type: data.entityType ?? null,
      entity_id: data.entityId ?? null,
      path: data.path ?? null,
      metadata: data.metadata ?? {},
    });

    return { ok: !error };
  });
