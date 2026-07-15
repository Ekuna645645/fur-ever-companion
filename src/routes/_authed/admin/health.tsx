import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Database,
  Gauge,
  HardDrive,
  Plug,
  RefreshCw,
  Server,
  Timer,
  Users,
} from "lucide-react";

import { DashboardShell, PageHeader } from "@/components/dashboard-shell";
import { ADMIN_NAV } from "@/lib/nav";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { healthQuery } from "@/lib/queries";
import type { HealthTable } from "@/rpc/health";

export const Route = createFileRoute("/_authed/admin/health")({
  beforeLoad: ({ context }) => {
    // The health console is super-admin only. Plain admins get bounced to their
    // own overview. The RPCs re-check this in the database regardless.
    if (!context.user?.isSuperAdmin) {
      throw redirect({ to: "/admin" });
    }
    return { user: context.user };
  },
  component: HealthPage,
});

/** Free-plan database quota, used only as a reference for the storage bar. */
const DB_QUOTA_BYTES = 500 * 1024 * 1024;

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return "—";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatUptime(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function HealthPage() {
  const { user } = Route.useRouteContext();
  const { data, isPending, error, isFetching, refetch } = useQuery(healthQuery);

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title="System health"
        subtitle="A live look at the database and platform behind My Friend."
        action={
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn("mr-2 h-4 w-4", isFetching && "animate-spin")} />
            Refresh
          </Button>
        }
      />

      <p className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
        </span>
        Auto-refreshes every 15 seconds.
      </p>

      {isPending ? (
        <div className="space-y-6">
          <Skeleton className="h-24 rounded-3xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-3xl" />
            ))}
          </div>
        </div>
      ) : error ? (
        <Card className="rounded-3xl border-destructive/30 bg-destructive/5 p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-destructive" />
          <h3 className="text-xl">Couldn't reach the health API</h3>
          <p className="mt-2 text-muted-foreground">{error.message}</p>
        </Card>
      ) : (
        <div className="space-y-8">
          <ConnectionBanner connection={data.connection} />

          {/* Database */}
          <section>
            <SectionTitle icon={Database} title="Database" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                icon={HardDrive}
                label="Database size"
                value={data.overview?.db_size_pretty ?? "—"}
                tone="primary"
              />
              <StatTile
                icon={Plug}
                label="Connections"
                value={
                  data.overview
                    ? `${data.overview.connections_active} / ${data.overview.connections_max}`
                    : "—"
                }
                tone="secondary"
              />
              <StatTile
                icon={Gauge}
                label="Cache hit ratio"
                value={
                  data.overview?.cache_hit_ratio != null ? `${data.overview.cache_hit_ratio}%` : "—"
                }
                tone="accent"
              />
              <StatTile
                icon={Timer}
                label="Uptime"
                value={formatUptime(data.overview?.uptime_seconds)}
                tone="primary"
              />
            </div>

            {/* Storage usage against the free-plan reference quota. */}
            {data.overview && (
              <Card className="mt-4 rounded-3xl border-border/60 p-6">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-5 w-5 text-primary" />
                    <h3 className="text-lg">Storage used</h3>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {data.overview.db_size_pretty}
                    </span>{" "}
                    of {formatBytes(DB_QUOTA_BYTES)}{" "}
                    <span className="text-muted-foreground">(Free plan reference)</span>
                  </p>
                </div>
                <UsageBar used={data.overview.db_size_bytes} total={DB_QUOTA_BYTES} />
                <div className="mt-3 grid grid-cols-2 gap-4 text-sm text-muted-foreground sm:grid-cols-4">
                  <Metric label="Commits" value={data.overview.commits.toLocaleString()} />
                  <Metric label="Rollbacks" value={data.overview.rollbacks.toLocaleString()} />
                  <Metric
                    label="Files stored"
                    value={data.app?.storage_objects?.toLocaleString() ?? "—"}
                  />
                  <Metric label="Files size" value={formatBytes(data.app?.storage_bytes)} />
                </div>
              </Card>
            )}
          </section>

          {/* Application */}
          <section>
            <SectionTitle icon={Users} title="Accounts & activity" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                icon={Users}
                label="Total users"
                value={data.app?.users_total?.toLocaleString() ?? "—"}
                sub={
                  data.app
                    ? `${data.app.users_confirmed} confirmed · ${data.app.users_new_24h} new today`
                    : undefined
                }
                tone="secondary"
              />
              <StatTile
                icon={CalendarCheck}
                label="Bookings"
                value={data.app?.bookings_total?.toLocaleString() ?? "—"}
                sub={
                  data.app
                    ? `${data.app.bookings_pending} pending · ${data.app.bookings_completed} done`
                    : undefined
                }
                tone="primary"
              />
              <StatTile
                icon={Clock3}
                label="Provider applications"
                value={data.app?.providers_pending?.toLocaleString() ?? "—"}
                sub="awaiting approval"
                tone={data.app && data.app.providers_pending > 0 ? "primary" : "muted"}
              />
              <StatTile
                icon={Activity}
                label="Tracked events"
                value={data.app?.activity_total?.toLocaleString() ?? "—"}
                sub={
                  data.app
                    ? `${data.app.notifications_total.toLocaleString()} notifications`
                    : undefined
                }
                tone="accent"
              />
            </div>
          </section>

          {/* Tables */}
          <section>
            <SectionTitle icon={Database} title="Largest tables" />
            <TablesCard tables={data.tables} />
          </section>

          {/* Honest footnote about what Postgres can and can't tell us. */}
          <Card className="rounded-3xl border-border/60 bg-cream/40 p-6">
            <div className="flex items-start gap-3">
              <Server className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                These figures come straight from your Postgres instance in real time. Host-level CPU
                and memory aren't exposed to the database, so for those open the{" "}
                <span className="font-semibold text-foreground">Reports</span> tab in your Supabase
                dashboard. The <span className="font-semibold text-foreground">500 MB</span> figure
                is the Free-plan database limit — adjust it in the code if you're on a paid plan.
              </p>
            </div>
          </Card>
        </div>
      )}
    </DashboardShell>
  );
}

function ConnectionBanner({
  connection,
}: {
  connection: { ok: boolean; latency_ms: number; error: string | null };
}) {
  return (
    <Card
      className={cn(
        "flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-6",
        connection.ok ? "border-accent/40 bg-accent/15" : "border-destructive/30 bg-destructive/5",
      )}
    >
      <div className="flex items-center gap-4">
        <div
          className={cn(
            "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl",
            connection.ok
              ? "bg-accent/30 text-accent-foreground"
              : "bg-destructive/15 text-destructive",
          )}
        >
          {connection.ok ? (
            <CheckCircle2 className="h-7 w-7" />
          ) : (
            <AlertTriangle className="h-7 w-7" />
          )}
        </div>
        <div>
          <h3 className="text-xl">
            {connection.ok ? "Supabase is connected" : "Supabase is unreachable"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {connection.ok
              ? "The database answered this request."
              : (connection.error ?? "The health queries did not return.")}
          </p>
        </div>
      </div>
      <div className="text-right">
        <p className="font-display text-3xl font-bold">{connection.latency_ms} ms</p>
        <p className="text-sm text-muted-foreground">round trip</p>
      </div>
    </Card>
  );
}

const TONES = {
  primary: "bg-primary/10 text-primary",
  secondary: "bg-secondary/10 text-secondary",
  accent: "bg-accent/20 text-accent-foreground",
  muted: "bg-muted text-muted-foreground",
} as const;

function StatTile({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  tone: keyof typeof TONES;
}) {
  return (
    <Card className="rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)]">
      <div
        className={cn("mb-4 flex h-12 w-12 items-center justify-center rounded-2xl", TONES[tone])}
      >
        <Icon className="h-6 w-6" />
      </div>
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
    </Card>
  );
}

function SectionTitle({
  icon: Icon,
  title,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
}) {
  return (
    <h2 className="mb-4 flex items-center gap-2 text-xl">
      <Icon className="h-5 w-5 text-muted-foreground" />
      {title}
    </h2>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="font-semibold text-foreground">{value}</p>
    </div>
  );
}

function UsageBar({ used, total }: { used: number; total: number }) {
  const pct = Math.min(100, Math.round((used / total) * 100));
  // Stay calm until it actually matters — amber past 75%, red past 90%.
  const tone = pct >= 90 ? "bg-destructive" : pct >= 75 ? "bg-primary" : "bg-accent";
  return (
    <div className="space-y-1.5">
      <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", tone)}
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
      </div>
      <p className="text-right text-sm font-semibold">{pct}%</p>
    </div>
  );
}

function TablesCard({ tables }: { tables: HealthTable[] }) {
  if (tables.length === 0) {
    return (
      <Card className="rounded-3xl border-border/60 p-8 text-center text-muted-foreground">
        No table statistics available yet.
      </Card>
    );
  }

  const max = Math.max(...tables.map((t) => t.total_bytes), 1);

  return (
    <Card className="rounded-3xl border-border/60 p-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/60 text-left text-muted-foreground">
              <th className="px-4 py-3 font-semibold">Table</th>
              <th className="px-4 py-3 font-semibold">Rows (est.)</th>
              <th className="px-4 py-3 font-semibold">Size</th>
              <th className="hidden px-4 py-3 font-semibold sm:table-cell">Share</th>
            </tr>
          </thead>
          <tbody>
            {tables.map((t) => (
              <tr key={t.name} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3 font-mono font-semibold">{t.name}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {t.rows_estimate.toLocaleString()}
                </td>
                <td className="px-4 py-3 font-semibold">{t.total_pretty}</td>
                <td className="hidden px-4 py-3 sm:table-cell">
                  <div className="h-2 w-full max-w-[10rem] overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/60"
                      style={{ width: `${Math.max(Math.round((t.total_bytes / max) * 100), 2)}%` }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
