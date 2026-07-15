import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireUser } from "./guards";
import type { NotificationKind, ReminderKind } from "@/lib/domain";

export type NotificationRow = {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
};

export type ReminderRow = {
  id: string;
  pet_id: string | null;
  kind: ReminderKind;
  title: string;
  due_at: string;
  done_at: string | null;
  created_at: string;
};

export const listNotifications = createServerFn({ method: "GET" }).handler(
  async (): Promise<NotificationRow[]> => {
    const { supabase, user } = await requireUser();

    const { data, error } = await supabase
      .from("notifications")
      .select("id, kind, title, body, entity_type, entity_id, read_at, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as NotificationRow[];
  },
);

/** Powers the unread dot in the nav. */
export const countUnread = createServerFn({ method: "GET" }).handler(async (): Promise<number> => {
  const { supabase, user } = await requireUser();

  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("read_at", null);

  if (error) return 0;
  return count ?? 0;
});

export const markRead = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", user.id)
      .is("read_at", null);

    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

export const markAllRead = createServerFn({ method: "POST" }).handler(async () => {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);

  if (error) return { ok: false as const, message: error.message };
  return { ok: true as const };
});

// ---------------------------------------------------------------------------
// Reminders — the half of the Notifications Center the user writes themselves.
// ---------------------------------------------------------------------------

export const listReminders = createServerFn({ method: "GET" }).handler(
  async (): Promise<ReminderRow[]> => {
    const { supabase, user } = await requireUser();

    const { data, error } = await supabase
      .from("reminders")
      .select("id, pet_id, kind, title, due_at, done_at, created_at")
      .eq("owner_id", user.id)
      .order("due_at", { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as ReminderRow[];
  },
);

export const addReminder = createServerFn({ method: "POST" })
  .validator(
    z.object({
      title: z.string().min(1, "What should we remind you about?"),
      kind: z.enum(["vaccine", "meal", "walk", "grooming", "vet", "other"]),
      petId: z.string().uuid().nullable(),
      dueAt: z.string().min(1, "When is it due?"),
    }),
  )
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { error } = await supabase.from("reminders").insert({
      owner_id: user.id,
      pet_id: data.petId,
      kind: data.kind,
      title: data.title,
      due_at: new Date(data.dueAt).toISOString(),
    });

    if (error) return { ok: false as const, message: error.message };

    await supabase.from("activity_events").insert({
      user_id: user.id,
      event_type: "reminder_added",
      entity_type: "reminder",
      metadata: { title: data.title, kind: data.kind },
    });

    return { ok: true as const };
  });

export const setReminderDone = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().uuid(), done: z.boolean() }))
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { error } = await supabase
      .from("reminders")
      .update({ done_at: data.done ? new Date().toISOString() : null })
      .eq("id", data.id)
      .eq("owner_id", user.id);

    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

export const removeReminder = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { error } = await supabase
      .from("reminders")
      .delete()
      .eq("id", data.id)
      .eq("owner_id", user.id);

    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });
