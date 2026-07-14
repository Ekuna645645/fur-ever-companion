/**
 * Supabase connection details.
 *
 * These two values are safe to ship to the browser: the anon/publishable key
 * only ever grants what row-level security allows. Every table in this app has
 * RLS enabled, so the key on its own opens nothing. Never put the service_role
 * key in a VITE_* variable — that one bypasses RLS entirely.
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    "Missing Supabase env vars. Copy .env.example to .env and fill in " +
      "VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (Supabase dashboard → Project Settings → API). " +
      "On Vercel, add the same two under Project Settings → Environment Variables.",
  );
}

export const SUPABASE_URL: string = url;
export const SUPABASE_ANON_KEY: string = anonKey;
