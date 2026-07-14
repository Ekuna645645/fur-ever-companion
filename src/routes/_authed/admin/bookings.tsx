import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarX, Search, TriangleAlert } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader, type NavItem } from "@/components/dashboard-shell";
import { BookingCard } from "@/components/booking-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminBookingsQuery } from "@/lib/queries";
import { BOOKING_STATUS, SERVICES } from "@/lib/domain";
import type { BookingStatus, ServiceType } from "@/lib/domain";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/bookings")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    // Hand the narrowed user back down: past this guard it can never be null.
    return { user: context.user };
  },
  component: AdminBookings,
});

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/users", label: "Accounts" },
  { to: "/admin/bookings", label: "Bookings" },
  { to: "/admin/activity", label: "Activity" },
];

const STATUS_KEYS = Object.keys(BOOKING_STATUS) as BookingStatus[];
const SERVICE_KEYS = Object.keys(SERVICES) as ServiceType[];

/** Radix Select reserves "" for the placeholder, so "all" is the every-row value. */
const ALL = "all";

function AdminBookings() {
  const { user } = Route.useRouteContext();
  const { data, isPending, error } = useQuery(adminBookingsQuery);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>(ALL);
  const [service, setService] = useState<string>(ALL);

  const all = useMemo(() => data ?? [], [data]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return all.filter((booking) => {
      if (status !== ALL && booking.status !== status) return false;
      if (service !== ALL && booking.service !== service) return false;
      if (!needle) return true;
      return [booking.ref, booking.customer_name, booking.provider_name, booking.pet_name]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(needle));
    });
  }, [all, search, status, service]);

  /** Counts come off the unfiltered list, so the strip stays a stable overview. */
  const counts = useMemo(() => {
    const tally = Object.fromEntries(STATUS_KEYS.map((key) => [key, 0])) as Record<
      BookingStatus,
      number
    >;
    for (const booking of all) tally[booking.status] += 1;
    return tally;
  }, [all]);

  const filtersActive = search.trim() !== "" || status !== ALL || service !== ALL;

  const clearFilters = () => {
    setSearch("");
    setStatus(ALL);
    setService(ALL);
  };

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title="Bookings"
        subtitle="Every taxi ride, trim and sleepover ever booked on My Friend 🐾"
      />

      {error && (
        <Alert variant="destructive" className="rounded-3xl">
          <TriangleAlert className="h-4 w-4" />
          <AlertTitle>We couldn't fetch the bookings</AlertTitle>
          <AlertDescription>
            Something went wrong on our side. Give it a moment and refresh the page — every booking
            is safely on file.
          </AlertDescription>
        </Alert>
      )}

      {isPending && !error && (
        <>
          <Skeleton className="mb-6 h-12 rounded-xl" />
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-56 rounded-3xl" />
            ))}
          </div>
        </>
      )}

      {!isPending && !error && (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by reference, pet parent, pro or pet…"
                aria-label="Search bookings"
                className="h-12 rounded-xl pl-11"
              />
            </div>

            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label="Filter by status" className="h-12 rounded-xl sm:w-52">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value={ALL}>All statuses</SelectItem>
                {STATUS_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {BOOKING_STATUS[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={service} onValueChange={setService}>
              <SelectTrigger aria-label="Filter by service" className="h-12 rounded-xl sm:w-48">
                <SelectValue placeholder="All services" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value={ALL}>All services</SelectItem>
                {SERVICE_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {SERVICES[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
            <button
              type="button"
              onClick={() => setStatus(ALL)}
              aria-pressed={status === ALL}
              className={cn(
                "rounded-full border border-border/70 bg-cream/60 px-4 py-1.5 text-sm font-semibold transition hover:shadow-[var(--shadow-soft)]",
                status === ALL && "ring-2 ring-primary ring-offset-2 ring-offset-background",
              )}
            >
              All <span className="tabular-nums">{all.length}</span>
            </button>

            {STATUS_KEYS.map((key) => {
              const meta = BOOKING_STATUS[key];
              const active = status === key;
              return (
                <button
                  key={key}
                  type="button"
                  // Clicking the chip you're already on takes the filter back off.
                  onClick={() => setStatus(active ? ALL : key)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-semibold transition hover:shadow-[var(--shadow-soft)]",
                    meta.className,
                    active && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                  )}
                >
                  {meta.label} <span className="tabular-nums">{counts[key]}</span>
                </button>
              );
            })}
          </div>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{filtered.length}</span> of{" "}
              <span className="font-semibold text-foreground">{all.length}</span>{" "}
              {all.length === 1 ? "booking" : "bookings"}
            </p>
            {filtersActive && (
              <Button variant="outline" size="sm" className="rounded-full" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={CalendarX}
              title={all.length === 0 ? "No bookings yet" : "Nothing matches those filters"}
              hint={
                all.length === 0
                  ? "The moment a pet parent books their first taxi, trim or sleepover, it'll land right here."
                  : "Try a different reference, name or pet — or loosen the status and service filters."
              }
              action={
                filtersActive ? (
                  <Button variant="outline" className="rounded-full" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((booking) => (
                <BookingCard key={booking.id} booking={booking} perspective="admin" />
              ))}
            </div>
          )}
        </>
      )}
    </DashboardShell>
  );
}
