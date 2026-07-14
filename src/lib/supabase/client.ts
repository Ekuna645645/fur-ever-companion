import { createBrowserClient } from "@supabase/ssr";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/**
 * Supabase client for the browser.
 *
 * With no `cookies` adapter supplied, @supabase/ssr reads and writes
 * document.cookie itself — which is exactly what we want, because those are the
 * same cookies the server client wrote during SSR. That shared cookie jar is
 * what keeps the two halves of the session in agreement.
 *
 * isSingleton (the default) means repeated calls hand back the same instance,
 * so the realtime socket and the token-refresh timer are not duplicated.
 */
export const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
