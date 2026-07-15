import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { z } from "zod";

import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isProviderRole, type AppRole, type RoleStatus } from "@/lib/domain";

export type SessionUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: AppRole;
  roleStatus: RoleStatus;
  isAdmin: boolean;
  /** Super admin: everything an admin can do, plus the system-health console. */
  isSuperAdmin: boolean;
  /** True for a provider whose application an admin has not approved yet. */
  awaitingApproval: boolean;
};

/**
 * A user can hold more than one role (the super admin who is also a customer).
 * The UI needs exactly one "this is who you are" answer, so collapse them by
 * precedence: super admin, then admin, then an approved provider role, then
 * customer.
 */
function primaryRole(rows: { role: AppRole; status: RoleStatus }[]): {
  role: AppRole;
  status: RoleStatus;
} {
  const superAdmin = rows.find((r) => r.role === "super_admin" && r.status === "approved");
  if (superAdmin) return superAdmin;

  const admin = rows.find((r) => r.role === "admin" && r.status === "approved");
  if (admin) return admin;

  const approvedProvider = rows.find((r) => isProviderRole(r.role) && r.status === "approved");
  if (approvedProvider) return approvedProvider;

  const pendingProvider = rows.find((r) => isProviderRole(r.role));
  if (pendingProvider) return pendingProvider;

  return rows.find((r) => r.role === "customer") ?? { role: "customer", status: "approved" };
}

/**
 * The single source of truth for "who is making this request".
 *
 * Uses getUser(), not getSession(). getSession() decodes the cookie and trusts
 * whatever it finds; getUser() revalidates the JWT against the auth server. That
 * difference is the whole ballgame here — a hand-edited cookie claiming
 * role=admin must not get past the guard.
 */
export const fetchSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionUser | null> => {
    const supabase = getSupabaseServerClient();

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const [{ data: roleRows }, { data: profile }] = await Promise.all([
      supabase.from("user_roles").select("role, status").eq("user_id", user.id),
      supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    ]);

    const { role, status } = primaryRole(
      (roleRows ?? []) as { role: AppRole; status: RoleStatus }[],
    );

    // Cheap presence tracking for the admin panel. Fire-and-forget: a failed
    // heartbeat must never break the page load.
    void supabase
      .from("profiles")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", user.id);

    return {
      id: user.id,
      email: user.email ?? null,
      fullName: profile?.full_name ?? null,
      role,
      roleStatus: status,
      // A super admin is an admin with extra reach, so they see the admin UI too.
      isAdmin: role === "admin" || role === "super_admin",
      isSuperAdmin: role === "super_admin",
      awaitingApproval: isProviderRole(role) && status !== "approved",
    };
  },
);

const credentials = z.object({
  email: z.string().email("That doesn't look like an email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const signIn = createServerFn({ method: "POST" })
  .validator(credentials)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();

    const { data: result, error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (error) {
      return { ok: false as const, message: error.message };
    }

    if (result.user) {
      await supabase.from("activity_events").insert({
        user_id: result.user.id,
        event_type: "login",
        metadata: {},
      });
    }

    return { ok: true as const };
  });

const signUpInput = credentials.extend({
  fullName: z.string().min(1, "Please tell us your name."),
  phone: z.string().optional(),
  city: z.string().optional(),
  // Admin is missing on purpose: it is not selectable at signup, and the
  // database trigger downgrades it to customer even if someone forges it.
  role: z.enum(["customer", "pet_taxi_driver", "pet_groomer", "pet_sitter"]),
});

export const signUp = createServerFn({ method: "POST" })
  .validator(signUpInput)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();

    // Point the confirmation email back at whatever host actually served this
    // signup — localhost in dev, the preview URL on a Vercel preview, the real
    // domain in production. Without this, Supabase falls back to the project's
    // Site URL (which ships defaulted to http://localhost:3000), so a user who
    // signs up on the live site gets an email that links to localhost.
    //
    // The target host must ALSO be listed in Supabase's redirect allow list, or
    // Supabase ignores this and uses Site URL anyway (see SETUP.md).
    const origin = new URL(getRequestUrl()).origin;

    const { data: result, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        emailRedirectTo: `${origin}/login`,
        // handle_new_user() reads these to build the profile row and the
        // requested role in the same transaction as the auth user.
        data: {
          full_name: data.fullName,
          phone: data.phone ?? "",
          city: data.city ?? "",
          role: data.role,
        },
      },
    });

    if (error) {
      return { ok: false as const, message: error.message };
    }

    // With "Confirm email" switched on in Supabase, signUp returns a user but no
    // session — they have to click the link first. Tell the UI which it was
    // instead of pretending they are logged in.
    const needsEmailConfirmation = !result.session;

    return {
      ok: true as const,
      needsEmailConfirmation,
      awaitingApproval: data.role !== "customer",
    };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const supabase = getSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    await supabase.from("activity_events").insert({
      user_id: user.id,
      event_type: "logout",
      metadata: {},
    });
  }

  await supabase.auth.signOut();
  return { ok: true as const };
});
