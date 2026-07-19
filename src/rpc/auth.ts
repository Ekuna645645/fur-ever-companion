import { createServerFn } from "@tanstack/react-start";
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
  /** Support operator (or admin): can open the support console. */
  isOperator: boolean;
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

  const operator = rows.find((r) => r.role === "operator" && r.status === "approved");
  if (operator) return operator;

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

    const rows = (roleRows ?? []) as { role: AppRole; status: RoleStatus }[];
    const { role, status } = primaryRole(rows);
    const isAdmin = role === "admin" || role === "super_admin";
    const isOperator =
      isAdmin || rows.some((r) => r.role === "operator" && r.status === "approved");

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
      isAdmin,
      isSuperAdmin: role === "super_admin",
      isOperator,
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

const PARTNER_ROLE = z.enum([
  "pet_taxi_driver",
  "pet_groomer",
  "pet_sitter",
  "pet_walker",
  "pet_trainer",
  "veterinarian",
  "vet_clinic",
]);

const signUpInput = credentials
  .extend({
    fullName: z.string().min(1, "Please tell us your name."),
    phone: z.string().optional(),
    city: z.string().optional(),
    // A pet parent becomes a customer; a partner picks one or more provider
    // roles. Admin/operator/super_admin are never selectable here, and the DB
    // trigger downgrades anything forged.
    accountType: z.enum(["customer", "partner"]),
    roles: z.array(PARTNER_ROLE).optional(),
  })
  .refine((v) => v.accountType === "customer" || (v.roles && v.roles.length > 0), {
    message: "Pick at least one partner role.",
    path: ["roles"],
  });

export const signUp = createServerFn({ method: "POST" })
  .validator(signUpInput)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();

    // No emailRedirectTo here on purpose. Behind Vercel the same app answers on
    // several hostnames (the production alias, the per-deployment URL, the
    // git-branch URL), and the one the server sees for a given request is not
    // guaranteed to be the public alias. Passing a redirect that isn't in
    // Supabase's allow list makes signUp fail outright with "Invalid path
    // specified in request URL". Letting Supabase fall back to the project's
    // Site URL is the reliable choice — set that to your production domain in
    // the dashboard (see SETUP.md).
    const isPartner = data.accountType === "partner";

    const { data: result, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        // handle_new_user() reads these to build the profile and role rows in
        // the same transaction as the auth user. A partner sends `roles` (an
        // array, possibly several); a pet parent sends `role: "customer"`.
        data: {
          full_name: data.fullName,
          phone: data.phone ?? "",
          city: data.city ?? "",
          ...(isPartner ? { roles: data.roles } : { role: "customer" }),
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
      awaitingApproval: isPartner,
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
