import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, PawPrint, Sparkles } from "lucide-react";

import { DashboardShell, PageHeader } from "@/components/dashboard-shell";
import { formatWhen } from "@/components/booking-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { myPetsQuery } from "@/lib/queries";
import { SERVICES, SERVICE_LIST, petEmoji } from "@/lib/domain";
import type { ServiceType } from "@/lib/domain";
import { createBooking } from "@/rpc/bookings";
import { logActivity } from "@/rpc/activity";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/app/book")({
  component: BookPage,
});

const CUSTOMER_NAV = [
  { to: "/app", label: "My bookings" },
  { to: "/app/book", label: "Book a service" },
  { to: "/app/pets", label: "My pets" },
];

type Confirmation = {
  ref: string;
  service: ServiceType;
  scheduledFor: string;
  petName: string | null;
  address: string;
  dropoffAddress: string | null;
};

function BookPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const [service, setService] = useState<ServiceType | null>(null);
  const [petId, setPetId] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [address, setAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  // One booking_started event per booking, not one per tile the user tries on.
  const startLogged = useRef(false);

  // The date input's floor has to be *the user's* today. Computing it during
  // render would use the server's timezone during SSR and the browser's on
  // hydration, so it is filled in after mount instead.
  const [today, setToday] = useState("");
  useEffect(() => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    setToday(local.toISOString().slice(0, 10));
  }, []);

  const { data: pets, isPending: petsPending, error: petsError } = useQuery(myPetsQuery);

  const meta = service ? SERVICES[service] : null;
  const needsRoute = meta?.needsRoute ?? false;

  const bookMutation = useMutation({
    mutationFn: (input: {
      service: ServiceType;
      petId: string | null;
      scheduledFor: string;
      address: string;
      dropoffAddress?: string;
      notes?: string;
    }) => createBooking({ data: input }),
    onSuccess: (result, input) => {
      // createBooking reports failure in its payload rather than throwing.
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      setConfirmation({
        ref: result.ref,
        service: input.service,
        scheduledFor: input.scheduledFor,
        petName: pets?.find((p) => p.id === input.petId)?.name ?? null,
        address: input.address,
        dropoffAddress: input.dropoffAddress ?? null,
      });
      toast.success("Booking confirmed! 🎉");
    },
    onError: (err: Error) => {
      toast.error(err.message || "We couldn't place that booking. Please try again.");
    },
  });

  const pickService = (next: ServiceType) => {
    setService(next);
    if (!startLogged.current) {
      startLogged.current = true;
      // Analytics only — it must never delay or break the booking, so a failed
      // write is swallowed rather than left as an unhandled rejection.
      void logActivity({
        data: { eventType: "booking_started", metadata: { service: next } },
      }).catch(() => {});
    }
  };

  const resetForm = () => {
    setConfirmation(null);
    setService(null);
    setPetId(null);
    setDate("");
    setTime("");
    setAddress("");
    setDropoffAddress("");
    setNotes("");
    startLogged.current = false;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!service) {
      toast.error("Pick a service first — taxi, grooming or a sitter.");
      return;
    }
    if (!date || !time) {
      toast.error("We need a date and a time to book this.");
      return;
    }

    const scheduled = new Date(`${date}T${time}`);
    if (Number.isNaN(scheduled.getTime())) {
      toast.error("That date and time didn't look quite right.");
      return;
    }
    if (scheduled.getTime() <= Date.now()) {
      toast.error("Pick a time in the future — we can't fetch pets from the past! 🐾");
      return;
    }

    if (!address.trim()) {
      toast.error(
        needsRoute ? "Where should we pick your pet up?" : "We need an address to visit.",
      );
      return;
    }
    if (needsRoute && !dropoffAddress.trim()) {
      toast.error("Where is your pet headed? Add a drop-off address.");
      return;
    }

    bookMutation.mutate({
      service,
      petId,
      scheduledFor: scheduled.toISOString(),
      address: address.trim(),
      dropoffAddress: needsRoute ? dropoffAddress.trim() : undefined,
      notes: notes.trim() || undefined,
    });
  };

  // The router context types `user` as nullable app-wide; the /_authed guard has
  // already redirected anyone signed out, so this never renders in practice.
  if (!user) return null;

  return (
    <DashboardShell user={user} nav={CUSTOMER_NAV}>
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Book a service"
          subtitle={
            confirmation
              ? "That's sorted — your pet is in good hands. 🐾"
              : "A booking in under a minute. Five little steps."
          }
        />

        <Card className="rounded-3xl border-border/60 p-6 shadow-[var(--shadow-soft)] md:p-10">
          {!confirmation ? (
            <form onSubmit={handleSubmit} className="grid gap-8">
              {/* 1 — SERVICE */}
              <fieldset>
                <legend className="mb-3 block text-base font-semibold">1. Choose a service</legend>
                <div className="grid grid-cols-3 gap-3">
                  {SERVICE_LIST.map((key) => {
                    const s = SERVICES[key];
                    const selected = service === key;
                    return (
                      <button
                        type="button"
                        key={key}
                        onClick={() => pickService(key)}
                        aria-pressed={selected}
                        className={cn(
                          "flex flex-col items-center gap-2 rounded-2xl border-2 p-4 text-center transition",
                          selected
                            ? "border-primary bg-primary/10"
                            : "border-border hover:border-primary/50",
                        )}
                      >
                        <s.icon
                          className={cn(
                            "h-7 w-7",
                            selected ? "text-primary" : "text-muted-foreground",
                          )}
                        />
                        <span className="text-sm font-semibold sm:text-base">{s.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 min-h-5 text-sm text-muted-foreground">
                  {meta ? meta.tagline : "Tap the one your friend needs today."}
                </p>
              </fieldset>

              {/* 2 — PET */}
              <fieldset>
                <legend className="mb-1 block text-base font-semibold">2. Which pet?</legend>
                <p className="mb-3 text-sm text-muted-foreground">
                  Optional — but it helps your pro know who they're meeting.
                </p>

                {petsPending ? (
                  <div className="flex flex-wrap gap-2" aria-hidden>
                    <Skeleton className="h-12 w-32 rounded-full" />
                    <Skeleton className="h-12 w-28 rounded-full" />
                  </div>
                ) : petsError ? (
                  <p className="rounded-2xl bg-cream/70 px-4 py-3 text-sm text-muted-foreground">
                    We couldn't load your pets just now — you can still book without picking one.
                  </p>
                ) : pets && pets.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {pets.map((pet) => {
                      const selected = petId === pet.id;
                      return (
                        <button
                          type="button"
                          key={pet.id}
                          // A second tap clears the choice — the pet is optional.
                          onClick={() => setPetId(selected ? null : pet.id)}
                          aria-pressed={selected}
                          className={cn(
                            "flex items-center gap-2 rounded-full border-2 px-4 py-2.5 transition",
                            selected
                              ? "border-primary bg-primary/10"
                              : "border-border hover:border-primary/50",
                          )}
                        >
                          <span className="text-xl" aria-hidden>
                            {petEmoji(pet.species)}
                          </span>
                          <span className="font-semibold">{pet.name}</span>
                          {pet.breed && (
                            <span className="text-sm text-muted-foreground">{pet.breed}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-cream/70 px-4 py-3 text-sm text-muted-foreground">
                    <PawPrint className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <span>No pets on your profile yet.</span>
                    <Link to="/app/pets" className="font-semibold text-primary hover:underline">
                      Add one
                    </Link>
                    <span>— or book now and tell us later.</span>
                  </div>
                )}
              </fieldset>

              {/* 3 — WHEN */}
              <fieldset className="grid gap-4 sm:grid-cols-2">
                <legend className="mb-3 block text-base font-semibold">3. When?</legend>
                <div>
                  <Label htmlFor="date" className="mb-2 block">
                    Date
                  </Label>
                  <Input
                    id="date"
                    type="date"
                    min={today || undefined}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-12 rounded-xl"
                  />
                </div>
                <div>
                  <Label htmlFor="time" className="mb-2 block">
                    Time
                  </Label>
                  <Input
                    id="time"
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="h-12 rounded-xl"
                  />
                </div>
              </fieldset>

              {/* 4 — WHERE */}
              <fieldset className={cn("grid gap-4", needsRoute && "sm:grid-cols-2")}>
                <legend className="mb-3 block text-base font-semibold">4. Where?</legend>
                <div>
                  <Label htmlFor="address" className="mb-2 block">
                    {needsRoute ? "Pick-up" : "Address"}
                  </Label>
                  <Input
                    id="address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={
                      needsRoute ? "12 Maple Street, Apt 4" : "Where should we meet you?"
                    }
                    autoComplete="street-address"
                    className="h-12 rounded-xl"
                  />
                </div>
                {needsRoute && (
                  <div>
                    <Label htmlFor="dropoff" className="mb-2 block">
                      Drop-off
                    </Label>
                    <Input
                      id="dropoff"
                      value={dropoffAddress}
                      onChange={(e) => setDropoffAddress(e.target.value)}
                      placeholder="Happy Tails Vet Clinic"
                      className="h-12 rounded-xl"
                    />
                  </div>
                )}
              </fieldset>

              {/* 5 — NOTES */}
              <div>
                <Label htmlFor="notes" className="mb-2 block text-base font-semibold">
                  5. Notes <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shy with strangers, loves a chin scratch, allergic to chicken…"
                  className="min-h-24 rounded-xl"
                />
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={bookMutation.isPending}
                className="h-14 rounded-full bg-primary text-base hover:bg-primary/90"
              >
                {bookMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
                    Finding your pro…
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-5 w-5" aria-hidden />
                    Confirm booking
                  </>
                )}
              </Button>
            </form>
          ) : (
            <div className="py-8 text-center">
              <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-accent/30">
                <CheckCircle2 className="h-12 w-12 text-accent-foreground" aria-hidden />
              </div>
              <h2 className="mb-2 text-3xl">You're all set! 🎉</h2>
              <p className="mb-6 text-muted-foreground">
                We've booked {SERVICES[confirmation.service].label.toLowerCase()}
                {confirmation.petName ? ` for ${confirmation.petName}` : ""}. We'll match you with a
                trusted pro and let you know the moment they accept.
              </p>

              <dl className="inline-grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 rounded-2xl bg-cream/70 p-6 text-left">
                <dt className="text-muted-foreground">Reference</dt>
                <dd className="font-mono font-bold">{confirmation.ref}</dd>

                <dt className="text-muted-foreground">Service</dt>
                <dd className="font-semibold">{SERVICES[confirmation.service].label}</dd>

                <dt className="text-muted-foreground">When</dt>
                <dd className="font-semibold">{formatWhen(confirmation.scheduledFor)}</dd>

                {confirmation.petName && (
                  <>
                    <dt className="text-muted-foreground">Pet</dt>
                    <dd className="font-semibold">{confirmation.petName}</dd>
                  </>
                )}

                <dt className="text-muted-foreground">
                  {confirmation.dropoffAddress ? "Pick-up" : "Where"}
                </dt>
                <dd className="font-semibold">{confirmation.address}</dd>

                {confirmation.dropoffAddress && (
                  <>
                    <dt className="text-muted-foreground">Drop-off</dt>
                    <dd className="font-semibold">{confirmation.dropoffAddress}</dd>
                  </>
                )}
              </dl>

              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Button asChild size="lg" className="rounded-full bg-primary hover:bg-primary/90">
                  <Link to="/app">View my bookings</Link>
                </Button>
                <Button onClick={resetForm} size="lg" variant="outline" className="rounded-full">
                  Book another
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </DashboardShell>
  );
}
