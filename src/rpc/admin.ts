import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAdmin } from "./guards";
import { PROVIDER_ROLES, type AppRole, type Json, type RoleStatus } from "@/lib/domain";
import type { BookingRow } from "./bookings";

export type UserOverviewRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  city: string | null;
  created_at: string;
  last_seen_at: string | null;
  role: AppRole | null;
  role_status: RoleStatus | null;
  bookings_made: number;
  jobs_taken: number;
  activity_count: number;
  last_activity_at: string | null;
};

export type ActivityRow = {
  id: number;
  user_id: string | null;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  path: string | null;
  metadata: Record<string, Json>;
  created_at: string;
};

const USER_FIELDS =
  "id, email, full_name, phone, city, created_at, last_seen_at, role, role_status, " +
  "bookings_made, jobs_taken, activity_count, last_activity_at";

const BOOKING_FIELDS =
  "id, ref, service, status, scheduled_for, address, dropoff_address, notes, price_cents, " +
  "created_at, accepted_at, completed_at, customer_id, customer_name, customer_email, " +
  "customer_phone, provider_id, provider_name, provider_email, pet_id, pet_name, " +
  "pet_species, pet_breed, pet_age_years, pet_notes";

/** Every account, with their booking and activity counts. */
export const listUsers = createServerFn({ method: "GET" }).handler(
  async (): Promise<UserOverviewRow[]> => {
    const { supabase } = await requireAdmin();

    const { data, error } = await supabase
      .from("user_overview")
      .select(USER_FIELDS)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as UserOverviewRow[];
  },
);

/**
 * Provider applications waiting on a decision — ONE row per pending role, so a
 * partner who applied for several roles gets each approved independently
 * (user_overview collapses to a single role, which hid the siblings).
 */
export const listPendingApprovals = createServerFn({ method: "GET" }).handler(
  async (): Promise<UserOverviewRow[]> => {
    const { supabase } = await requireAdmin();

    const { data, error } = await supabase
      .from("pending_applications")
      .select(USER_FIELDS)
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as UserOverviewRow[];
  },
);

export const decideApplication = createServerFn({ method: "POST" })
  .validator(
    z.object({
      userId: z.string().uuid(),
      role: z.enum([
        "pet_taxi_driver",
        "pet_groomer",
        "pet_sitter",
        "pet_walker",
        "pet_trainer",
        "veterinarian",
        "vet_clinic",
      ]),
      status: z.enum(["approved", "rejected"]),
    }),
  )
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();

    const { error } = await supabase.rpc("set_role_status", {
      _user_id: data.userId,
      _role: data.role,
      _status: data.status,
    });

    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

/** Grant or revoke the support-operator role. Admins only. */
export const setOperator = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().uuid(), grant: z.boolean() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();

    if (data.grant) {
      const { error } = await supabase.from("user_roles").upsert(
        {
          user_id: data.userId,
          role: "operator",
          status: "approved",
          approved_at: new Date().toISOString(),
        },
        { onConflict: "user_id,role" },
      );
      if (error) return { ok: false as const, message: error.message };
    } else {
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", data.userId)
        .eq("role", "operator");
      if (error) return { ok: false as const, message: error.message };
    }
    return { ok: true as const };
  });

/**
 * Everything the admin can see about one account: who they are, what they
 * booked, and the full interaction trail.
 */
export const getUserDetail = createServerFn({ method: "GET" })
  .validator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();

    const [user, bookings, jobs, activity] = await Promise.all([
      supabase.from("user_overview").select(USER_FIELDS).eq("id", data.userId).maybeSingle(),
      supabase
        .from("booking_overview")
        .select(BOOKING_FIELDS)
        .eq("customer_id", data.userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("booking_overview")
        .select(BOOKING_FIELDS)
        .eq("provider_id", data.userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("activity_events")
        .select("id, user_id, event_type, entity_type, entity_id, path, metadata, created_at")
        .eq("user_id", data.userId)
        .order("created_at", { ascending: false })
        .limit(250),
    ]);

    if (user.error) throw new Error(user.error.message);

    return {
      user: (user.data ?? null) as unknown as UserOverviewRow | null,
      bookings: (bookings.data ?? []) as unknown as BookingRow[],
      jobs: (jobs.data ?? []) as unknown as BookingRow[],
      activity: (activity.data ?? []) as unknown as ActivityRow[],
    };
  });

export const listAllBookings = createServerFn({ method: "GET" }).handler(
  async (): Promise<BookingRow[]> => {
    const { supabase } = await requireAdmin();

    const { data, error } = await supabase
      .from("booking_overview")
      .select(BOOKING_FIELDS)
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as BookingRow[];
  },
);

/** The live firehose across all accounts, newest first. */
export const listRecentActivity = createServerFn({ method: "GET" }).handler(
  async (): Promise<(ActivityRow & { full_name: string | null; email: string | null })[]> => {
    const { supabase } = await requireAdmin();

    const [{ data, error }, { data: superRows }] = await Promise.all([
      supabase
        .from("activity_events")
        .select("id, user_id, event_type, entity_type, entity_id, path, metadata, created_at")
        .order("created_at", { ascending: false })
        .limit(150),
      supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "super_admin")
        .eq("status", "approved"),
    ]);

    if (error) throw new Error(error.message);

    // Super admins are invisible in the admin UI — drop their activity.
    const superIds = new Set((superRows ?? []).map((r) => r.user_id as string));
    const rows = ((data ?? []) as unknown as ActivityRow[])
      .filter((r) => !r.user_id || !superIds.has(r.user_id))
      .slice(0, 100);
    const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as string[];

    // One extra round trip beats a join here: activity_events has no FK-backed
    // embed to profiles that PostgREST can resolve automatically.
    const { data: people } = ids.length
      ? await supabase.from("profiles").select("id, full_name, email").in("id", ids)
      : { data: [] };

    const byId = new Map(
      (people ?? []).map((p) => [
        p.id as string,
        p as { full_name: string | null; email: string | null },
      ]),
    );

    return rows.map((r) => ({
      ...r,
      full_name: r.user_id ? (byId.get(r.user_id)?.full_name ?? null) : null,
      email: r.user_id ? (byId.get(r.user_id)?.email ?? null) : null,
    }));
  },
);

export type AdminStats = {
  totalUsers: number;
  customers: number;
  providers: number;
  pendingApprovals: number;
  bookingsTotal: number;
  bookingsPending: number;
  bookingsCompleted: number;
};

export const getAdminStats = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminStats> => {
    const { supabase } = await requireAdmin();

    // Count from user_roles directly: a user can hold several roles, so counting
    // the collapsed user_overview would miss providers and under-count pending
    // applications (a multi-role partner has several pending rows).
    const [rolesRes, profilesRes, bookings] = await Promise.all([
      supabase.from("user_roles").select("user_id, role, status"),
      supabase.from("profiles").select("id"),
      supabase.from("bookings").select("status"),
    ]);

    const roles = (rolesRes.data ?? []) as { user_id: string; role: AppRole; status: RoleStatus }[];
    const profiles = (profilesRes.data ?? []) as { id: string }[];
    const b = (bookings.data ?? []) as { status: string }[];

    // Super admins are invisible: exclude them from every count.
    const superIds = new Set(
      roles
        .filter((r) => r.role === "super_admin" && r.status === "approved")
        .map((r) => r.user_id),
    );
    const isProvider = (r: AppRole) => (PROVIDER_ROLES as readonly string[]).includes(r);
    const providerUsers = new Set(
      roles
        .filter((r) => r.status === "approved" && isProvider(r.role) && !superIds.has(r.user_id))
        .map((r) => r.user_id),
    );
    const customerUsers = new Set(
      roles
        .filter((r) => r.role === "customer" && r.status === "approved" && !superIds.has(r.user_id))
        .map((r) => r.user_id),
    );

    return {
      totalUsers: profiles.filter((p) => !superIds.has(p.id)).length,
      customers: customerUsers.size,
      providers: providerUsers.size,
      // One count per pending provider application (what the approvals queue shows).
      pendingApprovals: roles.filter((r) => r.status === "pending" && isProvider(r.role)).length,
      bookingsTotal: b.length,
      bookingsPending: b.filter((r) => r.status === "pending").length,
      bookingsCompleted: b.filter((r) => r.status === "completed").length,
    };
  },
);
