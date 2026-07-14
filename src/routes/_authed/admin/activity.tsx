import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Activity,
  CalendarCheck,
  Eye,
  LogIn,
  LogOut,
  PawPrint,
  ShieldCheck,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import { DashboardShell, PageHeader, EmptyState, type NavItem } from "@/components/dashboard-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { adminActivityQuery } from "@/lib/queries";
import { describeActivity } from "@/lib/domain";
import { cn } from "@/lib/utils";
import type { ActivityRow } from "@/rpc/admin";

export const Route = createFileRoute("/_authed/admin/activity")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    // Hand the narrowed user back down: past this guard it can never be null.
    return { user: context.user };
  },
  component: AdminActivity,
});

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/users", label: "Accounts" },
  { to: "/admin/bookings", label: "Bookings" },
  { to: "/admin/activity", label: "Activity" },
];

/** The feed carries the person's name alongside the raw event. */
type FeedRow = ActivityRow & { full_name: string | null; email: string | null };

type EventLook = { icon: LucideIcon; tile: string };

/**
 * Events are grouped by family rather than listed one by one — new event types
 * land in a sensible bucket instead of falling through to a generic dot.
 */
function eventLook(eventType: string): EventLook {
  if (eventType.startsWith("booking_")) {
    return { icon: CalendarCheck, tile: "bg-primary/10 text-primary" };
  }
  if (eventType.startsWith("role_")) {
    return { icon: ShieldCheck, tile: "bg-accent/25 text-accent-foreground" };
  }
  if (eventType === "signup") return { icon: UserPlus, tile: "bg-secondary/10 text-secondary" };
  if (eventType === "login") return { icon: LogIn, tile: "bg-secondary/10 text-secondary" };
  if (eventType === "logout") return { icon: LogOut, tile: "bg-secondary/10 text-secondary" };
  if (eventType.startsWith("pet_")) return { icon: PawPrint, tile: "bg-cream text-foreground" };
  if (eventType === "page_view") return { icon: Eye, tile: "bg-muted text-muted-foreground" };
  return { icon: Activity, tile: "bg-muted text-muted-foreground" };
}

/** Pills need to stay narrow, so they get the slug — the row itself gets prose. */
function pillLabel(eventType: string): string {
  return eventType.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

function formatStamp(iso: string): string {
  const then = new Date(iso).getTime();
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function formatFullStamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Metadata is free-form JSON, so anything non-scalar gets stringified, not dropped. */
function metadataChips(metadata: Record<string, unknown> | null): [string, string][] {
  if (!metadata) return [];
  return Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => [
      key.replace(/_/g, " "),
      typeof value === "object" ? JSON.stringify(value) : String(value),
    ]);
}

function AdminActivity() {
  const { user } = Route.useRouteContext();
  const { data, isPending, error } = useQuery(adminActivityQuery);

  const [selected, setSelected] = useState<string[]>([]);

  // Memoised because the `?? []` fallback would otherwise hand a brand-new array
  // to the memos below on every render, defeating them.
  const rows = useMemo<FeedRow[]>(() => data ?? [], [data]);

  // The filter offers only what the feed actually contains — a hardcoded list
  // would rot the moment someone logs a new event type.
  const eventTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.event_type, (counts.get(row.event_type) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [rows]);

  // No selection means "everything" — an empty feed is never the filter's fault.
  const visible = useMemo(
    () => (selected.length === 0 ? rows : rows.filter((r) => selected.includes(r.event_type))),
    [rows, selected],
  );

  const toggle = (eventType: string) =>
    setSelected((current) =>
      current.includes(eventType)
        ? current.filter((t) => t !== eventType)
        : [...current, eventType],
    );

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title="Activity"
        subtitle="Every paw print across My Friend — sign-ups, bookings, pets and approvals, newest first."
      />

      <p className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent"
        />
        Live feed · refreshes itself every 30 seconds
      </p>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertTitle>We couldn't fetch the activity feed</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      {isPending && !error && (
        <Card className="rounded-3xl border-border/60 p-6">
          <div className="space-y-6">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-56" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <Skeleton className="hidden h-4 w-16 sm:block" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {!isPending && !error && eventTypes.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {eventTypes.map(([eventType, count]) => {
            const active = selected.includes(eventType);
            const look = eventLook(eventType);
            return (
              <button
                key={eventType}
                type="button"
                onClick={() => toggle(eventType)}
                aria-pressed={active}
                className={cn(
                  badgeVariants({ variant: "outline" }),
                  "cursor-pointer rounded-full px-3 py-1.5 transition",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border/70 bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
                )}
              >
                <look.icon className="mr-1.5 h-3.5 w-3.5" />
                {pillLabel(eventType)}
                <span className="ml-1.5 tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
          {selected.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full text-muted-foreground"
              onClick={() => setSelected([])}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}

      {!isPending && !error && visible.length === 0 && (
        <EmptyState
          icon={Activity}
          title={rows.length === 0 ? "It's quiet in here 🐾" : "Nothing matches those filters"}
          hint={
            rows.length === 0
              ? "The moment someone signs up, books a groomer or adds a pet, it'll appear right here."
              : "Try picking a different event type, or clear the filters to see the whole feed."
          }
          action={
            selected.length > 0 ? (
              <Button variant="outline" className="rounded-full" onClick={() => setSelected([])}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!isPending && !error && visible.length > 0 && (
        <Card className="rounded-3xl border-border/60 px-6 transition hover:shadow-[var(--shadow-soft)]">
          <ol className="divide-y divide-border/60">
            {visible.map((row) => {
              const look = eventLook(row.event_type);
              const chips = metadataChips(row.metadata);
              const who = row.full_name ?? row.email ?? "Someone";

              return (
                <li key={row.id} className="flex items-start gap-4 py-5">
                  <div
                    aria-hidden="true"
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                      look.tile,
                    )}
                  >
                    <look.icon className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-6">
                      {row.user_id ? (
                        <Link
                          to="/admin/users/$userId"
                          params={{ userId: row.user_id }}
                          className="font-semibold hover:text-primary hover:underline"
                        >
                          {who}
                        </Link>
                      ) : (
                        <span className="font-semibold">{who}</span>
                      )}{" "}
                      <span className="text-muted-foreground">
                        {describeActivity(row.event_type)}
                      </span>
                    </p>

                    {row.path && (
                      <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                        {row.path}
                      </p>
                    )}

                    {chips.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {chips.map(([key, value]) => (
                          <li
                            key={key}
                            className="rounded-full bg-cream/70 px-2.5 py-1 text-xs text-muted-foreground"
                          >
                            <span className="font-semibold text-foreground">{key}:</span>{" "}
                            <span className="font-mono">{value}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <time
                    dateTime={row.created_at}
                    title={formatFullStamp(row.created_at)}
                    className="shrink-0 whitespace-nowrap pt-0.5 text-xs text-muted-foreground"
                  >
                    {formatStamp(row.created_at)}
                  </time>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
    </DashboardShell>
  );
}
