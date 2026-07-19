import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Hourglass,
  MapPin,
  PawPrint,
  TriangleAlert,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { DashboardShell, PageHeader, EmptyState } from "@/components/dashboard-shell";
import { formatWhen } from "@/components/booking-card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApprovalsQuery, adminStatsQuery } from "@/lib/queries";
import { ADMIN_NAV } from "@/lib/nav";
import { decideApplication } from "@/rpc/admin";
import { ROLES, SERVICES, SERVICE_FOR_ROLE, isProviderRole } from "@/lib/domain";
import type { ProviderRole, RoleStatus } from "@/lib/domain";
import type { UserOverviewRow } from "@/rpc/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    // Hand the narrowed user back down: past this guard it can never be null.
    return { user: context.user };
  },
  component: AdminOverview,
});

/** A pending row we've proved carries a provider role, so it can be decided on. */
type Application = UserOverviewRow & { role: ProviderRole };

function AdminOverview() {
  const { user } = Route.useRouteContext();

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title="Overview"
        subtitle="How the pack is doing today — and who's waiting to join it. 🐾"
      />

      <StatsSection />

      <section className="mt-10" aria-labelledby="applications-heading">
        <ApprovalsQueue />
      </section>
    </DashboardShell>
  );
}

function StatsSection() {
  const { data: stats, isPending, error } = useQuery(adminStatsQuery);

  if (isPending) {
    return (
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[7.5rem] rounded-3xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[7.5rem] rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive" className="rounded-3xl border-destructive/40 bg-destructive/5">
        <TriangleAlert className="h-4 w-4" />
        <AlertTitle>We couldn't fetch today's numbers</AlertTitle>
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    );
  }

  const urgent = stats.pendingApprovals > 0;

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatTile label="Total accounts" value={stats.totalUsers} icon={Users} />
        <StatTile
          label="Pet parents"
          value={stats.customers}
          icon={PawPrint}
          tile="bg-secondary/10 text-secondary"
        />
        <StatTile
          label="Providers"
          value={stats.providers}
          icon={BriefcaseBusiness}
          tile="bg-accent/25 text-accent-foreground"
        />
        <StatTile
          label="Pending approvals"
          value={stats.pendingApprovals}
          icon={Clock}
          tile="bg-primary/15 text-primary"
          hint={urgent ? "Needs your decision" : "All caught up"}
          // A queue with people waiting in it should look different from an empty one.
          highlight={urgent}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label="Bookings total" value={stats.bookingsTotal} icon={CalendarCheck} />
        <StatTile
          label="Waiting for a pro"
          value={stats.bookingsPending}
          icon={Hourglass}
          tile="bg-secondary/10 text-secondary"
        />
        <StatTile
          label="Completed"
          value={stats.bookingsCompleted}
          icon={CheckCircle2}
          tile="bg-accent/25 text-accent-foreground"
        />
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  tile = "bg-primary/10 text-primary",
  hint,
  highlight = false,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tile?: string;
  hint?: string;
  highlight?: boolean;
}) {
  return (
    <Card
      className={cn(
        "rounded-3xl border-border/60 p-5 transition hover:shadow-[var(--shadow-soft)]",
        highlight && "border-primary/50 bg-primary/5 shadow-[var(--shadow-soft)]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className={cn("mt-2 text-3xl font-bold md:text-4xl", highlight && "text-primary")}>
            {value}
          </p>
          {hint && (
            <p
              className={cn(
                "mt-1 text-xs font-semibold",
                highlight ? "text-primary" : "text-muted-foreground",
              )}
            >
              {hint}
            </p>
          )}
        </div>
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
            tile,
            highlight && "bg-primary text-primary-foreground",
          )}
        >
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </Card>
  );
}

function ApprovalsQueue() {
  const queryClient = useQueryClient();
  const { data: approvals, isPending, error } = useQuery(adminApprovalsQuery);

  const decide = useMutation({
    mutationFn: (vars: {
      userId: string;
      role: ProviderRole;
      status: Exclude<RoleStatus, "pending">;
    }) => decideApplication({ data: vars }),
    onSuccess: (result, vars) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(
        vars.status === "approved"
          ? `${ROLES[vars.role].label} approved — welcome to the pack! 🐾`
          : "Application rejected.",
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // A pending row whose role isn't a provider role is a data bug, not a decision
  // we can make — decideApplication only accepts the three provider roles. Skip it.
  const applications: Application[] = (approvals ?? []).flatMap((row) =>
    row.role && isProviderRole(row.role) ? [{ ...row, role: row.role }] : [],
  );

  return (
    <Card className="rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)] md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="applications-heading" className="text-2xl">
            Provider applications
          </h2>
          <p className="mt-1 text-muted-foreground">
            Pet pros can't take a single job until you say yes.
          </p>
        </div>
        {applications.length > 0 && (
          <Badge
            variant="outline"
            className="rounded-full border-primary/30 bg-primary/15 px-3 py-1.5 text-sm font-semibold text-primary"
          >
            {applications.length} waiting
          </Badge>
        )}
      </div>

      <div className="mt-6">
        {isPending ? (
          <ul className="grid gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <li key={i}>
                <Skeleton className="h-[6.5rem] rounded-2xl" />
              </li>
            ))}
          </ul>
        ) : error ? (
          <Alert
            variant="destructive"
            className="rounded-2xl border-destructive/40 bg-destructive/5"
          >
            <TriangleAlert className="h-4 w-4" />
            <AlertTitle>We couldn't load the applications</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        ) : applications.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No applications waiting"
            hint="Every pet pro has an answer. We'll pop the next one right here. 🐾"
          />
        ) : (
          <ul className="grid gap-3">
            {/* A partner can have several pending roles, so key by user+role. */}
            {applications.map((row) => (
              <ApplicationRow
                key={`${row.id}:${row.role}`}
                row={row}
                busy={
                  decide.isPending &&
                  decide.variables?.userId === row.id &&
                  decide.variables?.role === row.role
                }
                onDecide={(status) => decide.mutate({ userId: row.id, role: row.role, status })}
              />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function ApplicationRow({
  row,
  busy,
  onDecide,
}: {
  row: Application;
  busy: boolean;
  onDecide: (status: Exclude<RoleStatus, "pending">) => void;
}) {
  const roleMeta = ROLES[row.role];
  const serviceTile = SERVICES[SERVICE_FOR_ROLE[row.role]].tile;
  const name = row.full_name ?? "New pet pro";

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-cream/50 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
            serviceTile,
          )}
        >
          <roleMeta.icon className="h-6 w-6" />
        </div>

        <div className="min-w-0">
          <Link
            to="/admin/users/$userId"
            params={{ userId: row.id }}
            className="block truncate text-lg font-bold transition hover:text-primary hover:underline"
          >
            {name}
          </Link>
          {row.email && <p className="truncate text-sm text-muted-foreground">{row.email}</p>}

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
            <Badge
              variant="outline"
              className="rounded-full border-border/70 bg-background font-semibold"
            >
              <roleMeta.icon className="mr-1.5 h-3.5 w-3.5" />
              {roleMeta.label}
            </Badge>
            {row.city && (
              <span className="flex items-center gap-1">
                <MapPin className="h-4 w-4 shrink-0" />
                {row.city}
              </span>
            )}
            <span className="flex items-center gap-1">
              <CalendarClock className="h-4 w-4 shrink-0" />
              Applied {formatWhen(row.created_at)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 gap-2 sm:justify-end">
        <Button
          onClick={() => onDecide("approved")}
          disabled={busy}
          className="rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
          aria-label={`Approve ${name} as ${roleMeta.label}`}
        >
          <Check className="h-4 w-4" />
          Approve
        </Button>
        <Button
          onClick={() => onDecide("rejected")}
          disabled={busy}
          variant="outline"
          className="rounded-full border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Reject ${name}'s application`}
        >
          <X className="h-4 w-4" />
          Reject
        </Button>
      </div>
    </li>
  );
}
