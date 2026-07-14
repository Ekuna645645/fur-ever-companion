import { createServerClient } from "@supabase/ssr";
import { getCookies, setCookie, setResponseHeader } from "@tanstack/react-start/server";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/**
 * Supabase client for use inside server functions.
 *
 * Auth state lives in cookies rather than localStorage so that SSR can read the
 * session on the very first request — otherwise every guarded page would render
 * logged-out HTML and then flip to logged-in after hydration.
 *
 * The cookies are deliberately NOT httpOnly. @supabase/ssr's browser client
 * reads them back out of document.cookie to rehydrate the session, so making
 * them httpOnly would break client-side auth. The stored value is a JWT with a
 * short expiry — the same exposure as the localStorage default.
 */
export function getSupabaseServerClient() {
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return Object.entries(getCookies() ?? {}).map(([name, value]) => ({
          name,
          value: value ?? "",
        }));
      },

      setAll(cookiesToSet, headers) {
        for (const { name, value, options } of cookiesToSet) {
          setCookie(name, value, options);
        }

        // `headers` carries no-store directives that stop a CDN from caching a
        // response that has a freshly rotated auth cookie attached. It arrived
        // in @supabase/ssr 0.12; a one-arg setAll still typechecks and silently
        // drops them.
        //
        // Supabase only calls setAll when it actually rotates a token, which can
        // land after the SSR stream has begun — writing a header then throws.
        // The cookie is already set by that point, so a missed cache header is
        // not worth failing the request over.
        try {
          for (const [name, value] of Object.entries(headers ?? {})) {
            setResponseHeader(name, value);
          }
        } catch {
          /* response already sent */
        }
      },
    },
  });
}
