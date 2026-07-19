import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Activity,
  ArrowLeft,
  Ban,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Eye,
  Headset,
  Hourglass,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  PawPrint,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserX,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { DashboardShell, EmptyState } from "@/components/dashboard-shell";
import { BookingCard } from "@/components/booking-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { userDetailQuery } from "@/lib/queries";
import { ADMIN_NAV } from "@/lib/nav";
import { decideApplication, setOperator } from "@/rpc/admin";
import { ROLES, ROLE_STATUS, describeActivity, isProviderRole } from "@/lib/domain";
import type { ActivityRow, UserOverviewRow } from "@/rpc/admin";
import type { ProviderRole } from "@/lib/domain";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/users/$userId")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
  },
  component: AdminUserDetail,
});

function initials(row: UserOverviewRow): string {
  const source = row.full_name?.trim() || row.email?.trim() || "?";
  const parts = source.split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : source.slice(0, 2);
  return letters.toUpperCase();
}

function formatDay(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** The timeline is an audit trail, so it shows the exact moment — not "3h ago". */
function formatStamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

const ACTIVITY_ICONS: Record<string, LucideIcon> = {
  signup: UserPlus,
  login: LogIn,
  logout: LogOut,
  page_view: Eye,
  pet_added: PawPrint,
  pet_removed: Trash2,
  booking_started: Search,
  booking_created: CalendarPlus,
  booking_accepted: CheckCircle2,
  booking_in_progress: Hourglass,
  booking_completed: CalendarCheck,
  booking_cancelled: XCircle,
  booking_declined: Ban,
  profile_updated: UserPlus,
  role_approved: ShieldCheck,
  role_rejected: UserX,
};

function activityIcon(eventType: string): LucideIcon {
  return ACTIVITY_ICONS[eventType] ?? Activity;
}

/** Metadata is free-form JSON; nested values are stringified, never dumped raw. */
function renderMetaValue(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function metaLabel(key: string): string {
  return key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

function StatTile({
  icon: Icon,
  label,
  value,
  tile,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tile: string;
}) {
  return (
    <Card className="rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)]">
      <div className="flex items-center gap-4">
        <div
          className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", tile)}
        >
          <Icon className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <p className="text-3xl font-bold tabular-nums">{value}</p>
          <p className="truncate text-sm text-muted-foreground">{label}</p>
        </div>
      </div>
    </Card>
  );
}

function ActivityTimeline({ events }: { events: ActivityRow[] }) {
  if (events.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="Nothing tracked yet"
        hint="The moment they log in, browse or book, every step lands here — paw prints and all. 🐾"
      />
    );
  }

  return (
    <Card className="rounded-3xl border-border/60 p-6 md:p-8">
      <ol className="relative">
        {events.map((event, index) => {
          const Icon = activityIcon(event.event_type);
          const meta = Object.entries(event.metadata ?? {});
          const isLast = index === events.length - 1;

          return (
            <li key={event.id} className="flex gap-4">
              {/* Left rail: the dot, plus the line that connects it to the next event. */}
              <div className="flex flex-col items-center" aria-hidden="true">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                {!isLast && <div className="mt-2 w-0 flex-1 border-l border-border/60" />}
              </div>

              <div className={cn("min-w-0 flex-1", isLast ? "pb-1" : "pb-7")}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="font-semibold">{describeActivity(event.event_type)}</p>
                  <time
                    dateTime={event.created_at}
                    className="text-xs text-muted-foreground tabular-nums"
                  >
                    {formatStamp(event.created_at)}
                  </time>
                </div>

                {event.entity_type && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {metaLabel(event.entity_type)}
                    {event.entity_id ? (
                      <span className="font-mono text-xs"> · {event.entity_id}</span>
                    ) : null}
                  </p>
                )}

                {event.path && (
                  <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                    {event.path}
                  </p>
                )}

                {meta.length > 0 && (
                  <dl className="mt-3 grid gap-x-6 gap-y-2 rounded-xl bg-cream/60 p-3 text-sm sm:grid-cols-2">
                    {meta.map(([key, value]) => (
                      <div key={key} className="min-w-0">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {metaLabel(key)}
                        </dt>
                        <dd className="break-words font-medium">{renderMetaValue(value)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function AdminUserDetail() {
  const { user: admin } = Route.useRouteContext();
  const { userId } = Route.useParams();
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery(userDetailQuery(userId));

  const decide = useMutation({
    mutationFn: async (vars: { role: ProviderRole; status: "approved" | "rejected" }) =>
      decideApplication({ data: { userId, role: vars.role, status: vars.status } }),
    onSuccess: (result, vars) => {
      // Server fns report failure in the payload rather than throwing.
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(
        vars.status === "approved"
          ? "Approved — they can start taking jobs. 🐾"
          : "Application rejected.",
      );
    },
    onError: (mutationError) => {
      toast.error(mutationError.message);
    },
  });

  const operator = useMutation({
    mutationFn: async (grant: boolean) => setOperator({ data: { userId, grant } }),
    onSuccess: (result, grant) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(grant ? "Now a support operator. 💬" : "Operator access removed.");
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });

  const person = data?.user ?? null;
  const isOperator = person?.role === "operator";
  const roleMeta = person?.role ? ROLES[person.role] : null;
  const statusMeta = person?.role_status ? ROLE_STATUS[person.role_status] : null;
  // Narrowed once so the Approve/Reject buttons can pass a typed provider role.
  const providerRole: ProviderRole | null =
    person?.role && isProviderRole(person.role) ? person.role : null;

  return (
    <DashboardShell user={admin} nav={ADMIN_NAV}>
      <Link
        to="/admin/users"
        className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to accounts
      </Link>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertTitle>We couldn't open this account</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      {isPending && !error && (
        <div className="space-y-6">
          <Card className="rounded-3xl border-border/60 p-6 md:p-8">
            <div className="flex flex-wrap items-center gap-5">
              <Skeleton className="h-20 w-20 rounded-full" />
              <div className="space-y-3">
                <Skeleton className="h-8 w-56" />
                <Skeleton className="h-4 w-72" />
                <Skeleton className="h-4 w-40" />
              </div>
            </div>
          </Card>
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-3xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      )}

      {!isPending && !error && !person && (
        <Card className="rounded-3xl border-border/60 p-10 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <PawPrint className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-2xl">This account has wandered off</h1>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            We couldn't find anyone with that id. They may have been removed — let's head back to
            the pack.
          </p>
          <Button asChild className="mt-6 rounded-full bg-primary hover:bg-primary/90">
            <Link to="/admin/users">Back to accounts</Link>
          </Button>
        </Card>
      )}

      {!isPending && !error && person && data && (
        <>
          <Card className="rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)] md:p-8">
            <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
              <div className="flex flex-wrap items-start gap-5">
                <div
                  aria-hidden="true"
                  className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-cream text-2xl font-bold text-foreground"
                >
                  {initials(person)}
                </div>

                <div className="min-w-0">
                  <h1 className="text-3xl md:text-4xl">{person.full_name ?? "Unnamed friend"}</h1>

                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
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

                    {/* Each icon is decorative, so the term carries the label for
                        screen readers — a bare value would read as a lone string. */}
                    <dl className="grid gap-x-6 gap-y-1.5 text-sm text-muted-foreground sm:grid-cols-2">
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <dt className="sr-only">Email</dt>
                        <dd className="truncate">{person.email ?? "No email on file"}</dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <dt className="sr-only">Phone</dt>
                        <dd className="truncate">{person.phone ?? "No phone on file"}</dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <dt className="sr-only">City</dt>
                        <dd className="truncate">{person.city ?? "No city on file"}</dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <dt className="sr-only">Joined and last seen</dt>
                        <dd className="truncate">
                          Joined {formatDay(person.created_at)} · Last seen{" "}
                          {formatDay(person.last_seen_at)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>

              {providerRole && person.role_status === "pending" && (
                <div className="flex shrink-0 flex-wrap gap-2 md:flex-col">
                  <Button
                    onClick={() => decide.mutate({ role: providerRole, status: "approved" })}
                    disabled={decide.isPending}
                    className="rounded-full bg-primary hover:bg-primary/90"
                  >
                    <Check className="mr-1.5 h-4 w-4" />
                    Approve
                  </Button>
                  <Button
                    onClick={() => decide.mutate({ role: providerRole, status: "rejected" })}
                    disabled={decide.isPending}
                    variant="outline"
                    className="rounded-full"
                  >
                    <X className="mr-1.5 h-4 w-4" />
                    Reject
                  </Button>
                </div>
              )}
            </div>

            {/* Support access — grant/revoke the operator role (admins only). */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
              <div className="flex items-center gap-2 text-sm">
                <Headset className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Support operator</span>
                {isOperator && (
                  <Badge
                    variant="outline"
                    className="rounded-full border-accent/40 bg-accent/20 text-accent-foreground"
                  >
                    Active
                  </Badge>
                )}
              </div>
              <Button
                onClick={() => operator.mutate(!isOperator)}
                disabled={operator.isPending}
                variant="outline"
                size="sm"
                className="rounded-full"
              >
                {isOperator ? "Remove operator access" : "Make support operator"}
              </Button>
            </div>
          </Card>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <StatTile
              icon={CalendarCheck}
              label="Bookings made"
              value={person.bookings_made}
              tile="bg-primary/10 text-primary"
            />
            <StatTile
              icon={Briefcase}
              label="Jobs taken"
              value={person.jobs_taken}
              tile="bg-secondary/10 text-secondary"
            />
            <StatTile
              icon={Activity}
              label="Tracked events"
              value={person.activity_count}
              tile="bg-accent/25 text-accent-foreground"
            />
          </div>

          <Tabs defaultValue="activity" className="mt-8">
            <TabsList className="h-auto flex-wrap justify-start rounded-full bg-cream/60 p-1.5">
              <TabsTrigger
                value="activity"
                className="rounded-full px-5 py-2 text-sm font-semibold data-[state=active]:bg-background"
              >
                Activity ({data.activity.length})
              </TabsTrigger>
              <TabsTrigger
                value="bookings"
                className="rounded-full px-5 py-2 text-sm font-semibold data-[state=active]:bg-background"
              >
                Bookings ({data.bookings.length})
              </TabsTrigger>
              <TabsTrigger
                value="jobs"
                className="rounded-full px-5 py-2 text-sm font-semibold data-[state=active]:bg-background"
              >
                Jobs ({data.jobs.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="activity" className="mt-6">
              <ActivityTimeline events={data.activity} />
            </TabsContent>

            <TabsContent value="bookings" className="mt-6">
              {data.bookings.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title="No bookings yet"
                  hint="Once they book a taxi, a groom or a sitter, every booking shows up here."
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {data.bookings.map((booking) => (
                    <BookingCard key={booking.id} booking={booking} perspective="admin" />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="jobs" className="mt-6">
              {data.jobs.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title={providerRole ? "No jobs taken yet" : "Not a service pro"}
                  hint={
                    providerRole
                      ? "The jobs they accept from the pool will land here."
                      : `${person.full_name ?? "This friend"} is a ${
                          roleMeta?.label.toLowerCase() ?? "pet parent"
                        }, so there are no jobs to show — check their bookings instead.`
                  }
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {data.jobs.map((booking) => (
                    <BookingCard key={booking.id} booking={booking} perspective="admin" />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}
    </DashboardShell>
  );
}
