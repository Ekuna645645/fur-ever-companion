import { queryOptions } from "@tanstack/react-query";

import { fetchSession } from "@/rpc/auth";
import { fetchLang } from "@/rpc/i18n";
import { ROLES, isProviderRole, type AppRole } from "./domain";
import type { SessionUser } from "@/rpc/auth";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: () => fetchSession(),
  // Long enough that clicking around doesn't re-hit the auth server on every
  // navigation, short enough that an admin approving a provider shows up fast.
  staleTime: 30_000,
});

/** Active language, resolved once per request from the cookie for SSR. */
export const langQuery = queryOptions({
  queryKey: ["lang"],
  queryFn: () => fetchLang(),
  staleTime: Infinity,
});

/** Where a user lands after signing in, and what their sidebar links to. */
export function homeFor(user: SessionUser | null): string {
  if (!user) return "/login";
  // A provider still waiting on approval has no job pool to look at yet, so send
  // them to the customer side, where the pending banner explains the wait.
  if (user.awaitingApproval) return "/app";
  return ROLES[user.role].home;
}

export function canSeeAdmin(user: SessionUser | null): boolean {
  return !!user?.isAdmin;
}

export function canSeeProviderDesk(user: SessionUser | null): boolean {
  return !!user && isProviderRole(user.role) && user.roleStatus === "approved";
}

export function canSeeSupport(user: SessionUser | null): boolean {
  return !!user?.isOperator;
}

export function roleLabel(role: AppRole): string {
  return ROLES[role].label;
}
