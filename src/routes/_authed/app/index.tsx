import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Clock3, PawPrint } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { BookingCard, formatWhen } from "@/components/booking-card";
import { myBookingsQuery } from "@/lib/queries";
import { setBookingStatus } from "@/rpc/bookings";
import { ROLES, SERVICES } from "@/lib/domain";
import type { BookingRow } from "@/rpc/bookings";

const CUSTOMER_NAV = [
  { to: "/app", label: "My bookings" },
  { to: "/app/book", label: "Book a service" },
  { to: "/app/pets", label: "My pets" },
];

/** A booking is "done with" once it lands in one of these. */
const CLOSED_STATUSES = ["completed", "cancelled"] as const;

/** Only these two are still cancellable — anything later is already in motion. */
const CANCELLABLE_STATUSES = ["pending", "accepted"] as const;

export const Route = createFileRoute("/_authed/app/")({
  component: MyBookings,
});

function MyBookings() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: bookings, isPending, error } = useQuery(myBookingsQuery);

  const cancelBooking = useMutation({
    mutationFn: (bookingId: string) =>
      setBookingStatus({ data: { bookingId, status: "cancelled" } }),
    onSuccess: async (result) => {
      // Server fns report failure in the payload rather than throwing.
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
      toast.success("Booking cancelled — your pet's calendar is clear again 🐾");
    },
    onError: () => toast.error("We couldn't cancel that just now. Please try again."),
  });

  const { upcoming, past } = useMemo(() => {
    const rows = bookings ?? [];
    const closed = (b: BookingRow) => (CLOSED_STATUSES as readonly string[]).includes(b.status);

    return {
      upcoming: rows
        .filter((b) => !closed(b))
        .sort((a, b) => new Date(a.scheduled_for).getTime() - new Date(b.scheduled_for).getTime()),
      past: rows.filter(closed),
    };
  }, [bookings]);

  // The /_authed guard redirects anyone signed out, so this never renders in practice.
  if (!user) return null;

  const roleMeta = ROLES[user.role];

  return (
    <DashboardShell user={user} nav={CUSTOMER_NAV}>
      {user.awaitingApproval && (
        <Card className="mb-8 rounded-3xl border-accent/40 bg-accent/20 p-6 transition hover:shadow-[var(--shadow-soft)] md:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-background/70">
              <Clock3 className="h-7 w-7 text-primary" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl md:text-2xl">
                Your {roleMeta.label} application is in review
              </h2>
              <p className="mt-2 text-muted-foreground">
                One of our humans is looking it over now — we'll open your job board the moment
                you're approved. In the meantime you can use My Friend as a pet parent: add your
                pets and book taxis, grooming or a sitter, just like everyone else. 🐾
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild className="rounded-full bg-primary hover:bg-primary/90">
                  <Link to="/app/book">Book a service</Link>
                </Button>
                <Button asChild variant="outline" className="rounded-full">
                  <Link to="/app/pets">Add a pet</Link>
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      <PageHeader
        title="My bookings"
        subtitle="Every ride, bath and belly rub you've lined up for your furry family."
        action={
          <Button asChild className="rounded-full bg-primary hover:bg-primary/90">
            <Link to="/app/book">Book a service</Link>
          </Button>
        }
      />

      {isPending && (
        <div className="grid gap-6 lg:grid-cols-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 rounded-3xl" />
          ))}
        </div>
      )}

      {error && (
        <Card
          role="alert"
          className="rounded-3xl border-destructive/30 bg-destructive/5 p-8 text-center"
        >
          <h2 className="text-xl">We couldn't fetch your bookings</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Something went wrong on our end. Give it another try — your bookings are safe.
          </p>
          <Button
            onClick={() => queryClient.invalidateQueries({ queryKey: ["bookings"] })}
            variant="outline"
            className="mt-6 rounded-full"
          >
            Try again
          </Button>
        </Card>
      )}

      {!isPending && !error && upcoming.length === 0 && past.length === 0 && (
        <EmptyState
          icon={PawPrint}
          title="No bookings yet"
          hint="Your pet's calendar is wide open. Book a taxi, a grooming session or a sitter and it'll show up right here."
          action={
            <Button asChild size="lg" className="rounded-full bg-primary hover:bg-primary/90">
              <Link to="/app/book">Book your first service</Link>
            </Button>
          }
        />
      )}

      {!isPending && !error && upcoming.length > 0 && (
        <section aria-labelledby="upcoming-heading" className="mb-12">
          <h2 id="upcoming-heading" className="mb-5 text-2xl">
            Upcoming
          </h2>
          <div className="grid gap-6 lg:grid-cols-2">
            {upcoming.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                perspective="customer"
                actions={
                  (CANCELLABLE_STATUSES as readonly string[]).includes(booking.status) ? (
                    <CancelBookingDialog
                      booking={booking}
                      busy={cancelBooking.isPending && cancelBooking.variables === booking.id}
                      onConfirm={() => cancelBooking.mutate(booking.id)}
                    />
                  ) : undefined
                }
              />
            ))}
          </div>
        </section>
      )}

      {!isPending && !error && past.length > 0 && (
        <section aria-labelledby="past-heading">
          <h2 id="past-heading" className="mb-5 text-2xl">
            Past
          </h2>
          <div className="grid gap-6 lg:grid-cols-2">
            {past.map((booking) => (
              <BookingCard key={booking.id} booking={booking} perspective="customer" />
            ))}
          </div>
        </section>
      )}
    </DashboardShell>
  );
}

function CancelBookingDialog({
  booking,
  busy,
  onConfirm,
}: {
  booking: BookingRow;
  busy: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const service = SERVICES[booking.service];
  const petName = booking.pet_name ?? "your pet";

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="rounded-full" disabled={busy}>
          {busy ? "Cancelling…" : "Cancel booking"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-2xl">Cancel this booking?</AlertDialogTitle>
          <AlertDialogDescription>
            {service.label} for {petName} on {formatWhen(booking.scheduled_for)} will be called off
            {booking.provider_name ? `, and we'll let ${booking.provider_name} know` : ""}. You can
            always book again — {petName} won't hold it against you. 🐾
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full">Keep it</AlertDialogCancel>
          <AlertDialogAction
            className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={onConfirm}
          >
            Yes, cancel it
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
