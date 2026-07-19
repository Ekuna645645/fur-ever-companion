import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Inbox, PawPrint, PlayCircle, TriangleAlert, Undo2 } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { BookingCard } from "@/components/booking-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { SERVICES, isProviderRole } from "@/lib/domain";
import { availableJobsQuery, myJobsQuery } from "@/lib/queries";
import { PROVIDER_NAV } from "@/lib/nav";
import { useT } from "@/lib/i18n/context";
import { acceptJob, setBookingStatus, type BookingRow } from "@/rpc/bookings";

export const Route = createFileRoute("/_authed/provider/")({
  beforeLoad: ({ context }) => {
    const u = context.user;
    // A provider who is still pending (or was rejected) has no desk to stand at.
    if (!u || !isProviderRole(u.role) || u.roleStatus !== "approved") {
      throw redirect({ to: "/app" });
    }
  },
  component: ProviderDesk,
});

type JobStatus = "in_progress" | "completed" | "declined";

function JobsGridSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-52 rounded-3xl" />
      ))}
    </div>
  );
}

function LoadError({ what }: { what: string }) {
  return (
    <Alert variant="destructive" className="rounded-3xl">
      <TriangleAlert className="h-4 w-4" />
      <AlertTitle>We couldn't fetch {what}</AlertTitle>
      <AlertDescription>
        Something went wrong on our side. Give it a moment and refresh the page — your jobs are
        safe.
      </AlertDescription>
    </Alert>
  );
}

function ProviderDesk() {
  const context = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { t } = useT();

  // The router context types `user` as nullable app-wide; beforeLoad above has
  // already sent anyone without an approved provider account back to /app.
  const user = context.user!;
  // An account can now hold several approved provider roles (e.g. walker +
  // trainer). `user.role` is the primary one, and the job pool below already
  // returns the union of every service they're approved for (RLS handles it),
  // so the header names the desk by their primary role but keeps the copy
  // service-agnostic — it stays accurate whether they wear one hat or many.
  const roleLabel = t(`roles.${user.role}`);

  const pool = useQuery(availableJobsQuery);
  const mine = useQuery(myJobsQuery);

  const accept = useMutation({
    mutationFn: (bookingId: string) => acceptJob({ data: { bookingId } }),
    onSuccess: (result) => {
      if (!result.ok) {
        // Losing the race is routine, not a crash: two providers, one job.
        toast.error(result.message);
        return;
      }
      toast.success("Job accepted — it's yours! 🐾");
    },
    onError: () => toast.error("We couldn't reach the job board. Try again in a second."),
    // Whoever won, the pool on screen is now out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["jobs"] }),
  });

  const changeStatus = useMutation({
    mutationFn: (vars: { bookingId: string; status: JobStatus }) =>
      setBookingStatus({ data: { bookingId: vars.bookingId, status: vars.status } }),
    onSuccess: (result, vars) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      const messages: Record<JobStatus, string> = {
        in_progress: "You're on the way — job started!",
        completed: "Job completed. Nice work! 🎉",
        declined: "Job returned to the pool for another pro.",
      };
      toast.success(messages[vars.status]);
    },
    onError: () => toast.error("We couldn't update that job. Try again in a second."),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
  });

  const isBusy = (bookingId: string) =>
    (accept.isPending && accept.variables === bookingId) ||
    (changeStatus.isPending && changeStatus.variables?.bookingId === bookingId);

  const availableCount = pool.data?.length ?? 0;

  const myJobActions = (booking: BookingRow) => {
    const busy = isBusy(booking.id);

    if (booking.status === "accepted") {
      return (
        <>
          <Button
            onClick={() => changeStatus.mutate({ bookingId: booking.id, status: "in_progress" })}
            disabled={busy}
            className="rounded-full bg-primary hover:bg-primary/90"
          >
            <PlayCircle className="h-4 w-4" /> Start job
          </Button>
          <ReturnToPoolButton
            booking={booking}
            disabled={busy}
            onConfirm={() => changeStatus.mutate({ bookingId: booking.id, status: "declined" })}
          />
        </>
      );
    }

    if (booking.status === "in_progress") {
      return (
        <Button
          onClick={() => changeStatus.mutate({ bookingId: booking.id, status: "completed" })}
          disabled={busy}
          className="rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
        >
          <CheckCircle2 className="h-4 w-4" /> Mark complete
        </Button>
      );
    }

    // completed / cancelled / declined are read-only history.
    return null;
  };

  return (
    <DashboardShell user={user} nav={PROVIDER_NAV}>
      <PageHeader
        title={`${roleLabel} desk`}
        subtitle="Fresh jobs from pet parents near you — grab the ones that fit your day."
      />

      <Tabs defaultValue="available">
        <TabsList className="h-auto rounded-full border border-border/60 bg-cream/60 p-1.5">
          <TabsTrigger
            value="available"
            className="gap-2 rounded-full px-5 py-2 text-sm font-semibold data-[state=active]:shadow-[var(--shadow-soft)]"
          >
            Available jobs
            {availableCount > 0 && (
              <Badge className="rounded-full bg-primary px-2 py-0 text-[0.7rem] text-primary-foreground">
                {availableCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="mine"
            className="rounded-full px-5 py-2 text-sm font-semibold data-[state=active]:shadow-[var(--shadow-soft)]"
          >
            My jobs
          </TabsTrigger>
        </TabsList>

        <TabsContent value="available" className="mt-6">
          <p className="mb-5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <PawPrint className="h-4 w-4" />
            The board refreshes itself every 15 seconds — no need to reload.
          </p>

          {pool.isPending ? (
            <JobsGridSkeleton />
          ) : pool.error ? (
            <LoadError what="the job board" />
          ) : availableCount === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No jobs waiting right now"
              hint="The board refreshes automatically every few seconds, so keep this tab open — the next request will pop up here on its own."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {pool.data.map((booking) => (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  perspective="provider"
                  actions={
                    <Button
                      onClick={() => accept.mutate(booking.id)}
                      disabled={isBusy(booking.id)}
                      className="rounded-full bg-primary hover:bg-primary/90"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Accept job
                    </Button>
                  }
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="mine" className="mt-6">
          {mine.isPending ? (
            <JobsGridSkeleton />
          ) : mine.error ? (
            <LoadError what="your jobs" />
          ) : mine.data.length === 0 ? (
            <EmptyState
              icon={PawPrint}
              title="You haven't taken a job yet"
              hint="Hop over to the Available jobs tab and claim your first one — a furry friend is waiting."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {mine.data.map((booking) => (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  perspective="provider"
                  actions={myJobActions(booking)}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </DashboardShell>
  );
}

/** Handing a job back is not undoable by the provider, so it asks first. */
function ReturnToPoolButton({
  booking,
  disabled,
  onConfirm,
}: {
  booking: BookingRow;
  disabled: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={disabled} className="rounded-full">
          <Undo2 className="h-4 w-4" /> Return to pool
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-2xl">Return this job to the pool?</AlertDialogTitle>
          <AlertDialogDescription>
            {booking.pet_name ? `${booking.pet_name}'s ` : "This "}
            {SERVICES[booking.service].label.toLowerCase()} booking ({booking.ref}) goes back on the
            board for another pro to pick up. You won't be able to take it back yourself.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full">Keep it</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
            className="rounded-full bg-primary hover:bg-primary/90"
          >
            Yes, return it
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
