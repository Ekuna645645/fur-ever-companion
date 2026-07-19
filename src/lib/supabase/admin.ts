import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_URL } from "./env";

/**
 * Service-role Supabase client — bypasses RLS. Server-only, and used only for
 * operations that must not be forgeable from a normal session: marking an order
 * paid after Stripe confirms it, and flushing the SMS outbox.
 *
 * The key lives in SUPABASE_SERVICE_ROLE_KEY (a plain server env var, NOT VITE_*,
 * so it never reaches the browser bundle). Anything that needs this client must
 * handle it being unconfigured gracefully.
 */
let cached: SupabaseClient | null = null;

export function getSupabaseAdminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Add it as a (non-VITE) server env var in Vercel " +
        "so payments and SMS sending can run with elevated privileges.",
    );
  }
  if (!cached) {
    cached = createClient(SUPABASE_URL, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}

export function hasAdminClient(): boolean {
  return !!process.env.SUPABASE_SERVICE_ROLE_KEY;
}
