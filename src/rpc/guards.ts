import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * These guards are a convenience for returning clean errors, not the security
 * boundary. The real boundary is row-level security in Postgres: even if a
 * guard were missing, the anon key cannot read another user's rows. Treat a
 * guard failing as "show a nice message", not "we just prevented a breach".
 */

export class AuthError extends Error {
  constructor(message = "You need to be signed in.") {
    super(message);
    this.name = "AuthError";
  }
}

export async function requireUser() {
  const supabase = getSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) throw new AuthError();

  return { supabase, user };
}

export async function requireAdmin() {
  const { supabase, user } = await requireUser();

  // Super admins are admins-plus, so they satisfy every admin gate. This mirrors
  // the database's is_admin(), which also treats super_admin as admin.
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "super_admin"])
    .eq("status", "approved")
    .limit(1);

  if (error || !data || data.length === 0) throw new AuthError("Admins only.");

  return { supabase, user };
}

export async function requireSuperAdmin() {
  const { supabase, user } = await requireUser();

  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "super_admin")
    .eq("status", "approved")
    .maybeSingle();

  if (error || !data) throw new AuthError("Super admins only.");

  return { supabase, user };
}

// Support operators — plus admins/super-admins, who are operators too.
export async function requireOperator() {
  const { supabase, user } = await requireUser();

  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["operator", "admin", "super_admin"])
    .eq("status", "approved")
    .limit(1);

  if (error || !data || data.length === 0) throw new AuthError("Operators only.");

  return { supabase, user };
}
