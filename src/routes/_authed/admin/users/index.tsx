import { createFileRoute, redirect, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Search, Users } from "lucide-react";

import { DashboardShell, PageHeader, EmptyState } from "@/components/dashboard-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminUsersQuery } from "@/lib/queries";
import { ROLES, ROLE_STATUS } from "@/lib/domain";
import type { AppRole } from "@/lib/domain";
import type { UserOverviewRow } from "@/rpc/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/users/")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    // Hand the guarded user back down so the component reads a non-null session
    // instead of re-asserting what this guard already proved.
    return { user: context.user };
  },
  component: AdminUsers,
});

const ADMIN_NAV = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/users", label: "Accounts" },
  { to: "/admin/bookings", label: "Bookings" },
  { to: "/admin/activity", label: "Activity" },
];

const ROLE_KEYS = Object.keys(ROLES) as AppRole[];

/** "All roles" needs a non-empty value — Radix Select reserves "" for the placeholder. */
const ALL_ROLES = "all";

function initials(row: UserOverviewRow): string {
  const source = row.full_name?.trim() || row.email?.trim() || "?";
  const parts = source.split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : source.slice(0, 2);
  return letters.toUpperCase();
}

function formatJoined(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Recent visits read better as "3h ago"; anything older is just a date. */
function formatLastSeen(iso: string | null): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  const minutes = Math.round((Date.now() - then) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function AdminUsers() {
  const { user } = Route.useRouteContext();
  const router = useRouter();
  const { data, isPending, error } = useQuery(adminUsersQuery);

  const [search, setSearch] = useState("");
  const [role, setRole] = useState<string>(ALL_ROLES);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (data ?? []).filter((row) => {
      if (role !== ALL_ROLES && row.role !== role) return false;
      if (!needle) return true;
      return [row.full_name, row.email, row.city]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(needle));
    });
  }, [data, search, role]);

  const total = data?.length ?? 0;

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title="Accounts"
        subtitle={
          total === 0
            ? "Everyone who has ever signed up for My Friend."
            : total === 1
              ? "One account in the pack so far 🐾"
              : `${total} pet parents, pros and admins in the pack 🐾`
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email or city…"
            aria-label="Search accounts"
            className="h-12 rounded-xl pl-11"
          />
        </div>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger aria-label="Filter by role" className="h-12 rounded-xl sm:w-56">
            <SelectValue placeholder="All roles" />
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            <SelectItem value={ALL_ROLES}>All roles</SelectItem>
            {ROLE_KEYS.map((key) => (
              <SelectItem key={key} value={key}>
                {ROLES[key].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertTitle>We couldn't fetch the accounts</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      {isPending && !error && (
        <Card className="rounded-3xl border-border/60 p-6">
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-11 w-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="hidden h-8 w-24 rounded-full sm:block" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {!isPending && !error && rows.length === 0 && (
        <EmptyState
          icon={Users}
          title={total === 0 ? "No accounts yet" : "No one matches that search"}
          hint={
            total === 0
              ? "As soon as pet parents and pros sign up, they'll show up right here."
              : "Try a different name, email or city — or clear the role filter."
          }
          action={
            total > 0 ? (
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  setSearch("");
                  setRole(ALL_ROLES);
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!isPending && !error && rows.length > 0 && (
        <Card className="overflow-hidden rounded-3xl border-border/60 transition hover:shadow-[var(--shadow-soft)]">
          <div className="overflow-x-auto">
            <Table className="min-w-[56rem]">
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="px-6 py-4">Person</TableHead>
                  <TableHead className="px-4 py-4">Role</TableHead>
                  <TableHead className="px-4 py-4">Joined</TableHead>
                  <TableHead className="px-4 py-4">Last seen</TableHead>
                  <TableHead className="px-4 py-4 text-right">Bookings</TableHead>
                  <TableHead className="px-4 py-4 text-right">Jobs</TableHead>
                  <TableHead className="px-4 py-4 text-right">Events</TableHead>
                  <TableHead className="px-6 py-4 text-right">
                    <span className="sr-only">Open account</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const roleMeta = row.role ? ROLES[row.role] : null;
                  const statusMeta =
                    row.role_status && row.role_status !== "approved"
                      ? ROLE_STATUS[row.role_status]
                      : null;

                  return (
                    <TableRow
                      key={row.id}
                      // The button is the accessible affordance; the row click is a
                      // convenience for mouse users, so it needs no extra a11y wiring.
                      onClick={() =>
                        router.navigate({
                          to: "/admin/users/$userId",
                          params: { userId: row.id },
                        })
                      }
                      className="cursor-pointer border-border/60 hover:bg-cream/50"
                    >
                      <TableCell className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            aria-hidden="true"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-sm font-bold text-foreground"
                          >
                            {initials(row)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">
                              {row.full_name ?? "Unnamed friend"}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {row.email ?? "no email on file"}
                              {row.city ? ` · ${row.city}` : ""}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="px-4 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {roleMeta ? (
                            <Badge
                              variant="outline"
                              className="rounded-full border-border/70 bg-cream/60 font-semibold"
                            >
                              <roleMeta.icon className="mr-1.5 h-3.5 w-3.5" />
                              {roleMeta.label}
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="rounded-full border-border/70 text-muted-foreground"
                            >
                              No role yet
                            </Badge>
                          )}
                          {statusMeta && (
                            <Badge
                              variant="outline"
                              className={cn("rounded-full font-semibold", statusMeta.className)}
                            >
                              {statusMeta.label}
                            </Badge>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                        {formatJoined(row.created_at)}
                      </TableCell>

                      <TableCell className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                        {formatLastSeen(row.last_seen_at)}
                      </TableCell>

                      <TableCell className="px-4 py-4 text-right font-semibold tabular-nums">
                        {row.bookings_made}
                      </TableCell>
                      <TableCell className="px-4 py-4 text-right font-semibold tabular-nums">
                        {row.jobs_taken}
                      </TableCell>
                      <TableCell className="px-4 py-4 text-right font-semibold tabular-nums">
                        {row.activity_count}
                      </TableCell>

                      <TableCell className="px-6 py-4 text-right">
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="rounded-full"
                          // The row already navigates; let the link do it once, not twice.
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link to="/admin/users/$userId" params={{ userId: row.id }}>
                            View
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </DashboardShell>
  );
}
