import { createServerFn } from "@tanstack/react-start";

import { requireSuperAdmin } from "./guards";

export type HealthOverview = {
  postgres_version: string;
  db_size_bytes: number;
  db_size_pretty: string;
  connections_active: number;
  connections_max: number;
  cache_hit_ratio: number | null;
  commits: number;
  rollbacks: number;
  uptime_seconds: number;
  checked_at: string;
};

export type HealthApp = {
  users_total: number;
  users_confirmed: number;
  users_new_24h: number;
  bookings_total: number;
  bookings_pending: number;
  bookings_completed: number;
  providers_pending: number;
  activity_total: number;
  notifications_total: number;
  storage_objects: number | null;
  storage_bytes: number | null;
  checked_at: string;
};

export type HealthTable = {
  name: string;
  rows_estimate: number;
  total_bytes: number;
  total_pretty: string;
};

export type HealthReport = {
  /** Did the database answer at all, and how quickly. */
  connection: { ok: boolean; latency_ms: number; error: string | null };
  overview: HealthOverview | null;
  app: HealthApp | null;
  tables: HealthTable[];
};

/**
 * One round trip's worth of platform health, for the super-admin console.
 *
 * The three RPCs each re-check super-admin in the database, so even though this
 * server function guards first, the real boundary is in Postgres. The round-trip
 * latency is measured here — a successful reply IS the "Supabase connection"
 * health signal, so we never fabricate an up/down status we didn't observe.
 */
export const getHealthReport = createServerFn({ method: "GET" }).handler(
  async (): Promise<HealthReport> => {
    const { supabase } = await requireSuperAdmin();

    const started = Date.now();
    const [overviewRes, appRes, tablesRes] = await Promise.all([
      supabase.rpc("health_overview"),
      supabase.rpc("health_app"),
      supabase.rpc("health_tables"),
    ]);
    const latency = Date.now() - started;

    const firstError = overviewRes.error ?? appRes.error ?? tablesRes.error ?? null;

    return {
      connection: {
        ok: !firstError,
        latency_ms: latency,
        error: firstError?.message ?? null,
      },
      overview: (overviewRes.data ?? null) as HealthOverview | null,
      app: (appRes.data ?? null) as HealthApp | null,
      tables: (tablesRes.data ?? []) as unknown as HealthTable[],
    };
  },
);
