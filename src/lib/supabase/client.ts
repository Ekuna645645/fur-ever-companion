import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/**
 * Browser Supabase client, for realtime only (the support chat). Auth still
 * flows through server functions; this client is used to subscribe to live
 * message inserts.
 *
 * Constructed lazily and only ever called from the browser (inside effects), so
 * it never runs during SSR. With no `cookies` adapter it reads document.cookie —
 * the same jar the server wrote — so the realtime socket is authenticated as the
 * signed-in user and RLS filters what it receives.
 */
let client: SupabaseClient | null = null;

export function getBrowserSupabase(): SupabaseClient {
  if (!client) {
    client = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return client;
}
