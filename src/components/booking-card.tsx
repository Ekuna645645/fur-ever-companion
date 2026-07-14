import { CalendarClock, MapPin, StickyNote, User } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { BOOKING_STATUS, SERVICES, formatMoney, petEmoji } from "@/lib/domain";
import type { BookingStatus } from "@/lib/domain";
import type { BookingRow } from "@/rpc/bookings";

export function StatusBadge({ status }: { status: BookingStatus }) {
  const meta = BOOKING_STATUS[status];
  return (
    <Badge variant="outline" className={cn("shrink-0 rounded-full font-semibold", meta.className)}>
      {meta.label}
    </Badge>
  );
}

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * One booking, rendered the same way wherever it appears — the customer's list,
 * the provider's pool, the admin's table. `actions` is where each surface adds
 * its own buttons; `perspective` decides whose name is worth showing (a customer
 * cares who is coming, a provider cares who they are visiting).
 */
export function BookingCard({
  booking,
  perspective,
  actions,
}: {
  booking: BookingRow;
  perspective: "customer" | "provider" | "admin";
  actions?: ReactNode;
}) {
  const service = SERVICES[booking.service];
  const price = formatMoney(booking.price_cents);

  return (
    <Card className="rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)]">
      <div className="flex items-start gap-4">
        <div
          className={cn(
            "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl",
            service.tile,
          )}
        >
          <service.icon className="h-7 w-7" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="text-lg">{service.label}</h3>
            <StatusBadge status={booking.status} />
            <span className="font-mono text-xs text-muted-foreground">{booking.ref}</span>
          </div>

          <dl className="mt-3 grid gap-1.5 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
              <span className="font-semibold text-foreground">
                {formatWhen(booking.scheduled_for)}
              </span>
            </div>

            {booking.pet_name && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="w-4 shrink-0 text-center">{petEmoji(booking.pet_species)}</span>
                <span>
                  <span className="font-semibold text-foreground">{booking.pet_name}</span>
                  {booking.pet_breed ? ` · ${booking.pet_breed}` : ""}
                  {booking.pet_age_years != null ? ` · ${booking.pet_age_years} yrs` : ""}
                </span>
              </div>
            )}

            {/* A provider needs to know who they are meeting; a customer needs to
                know who is coming. Neither needs the other's contact details
                until the job is actually claimed. */}
            {perspective !== "customer" && booking.customer_name && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <User className="h-4 w-4 shrink-0" />
                <span>
                  {booking.customer_name}
                  {booking.status !== "pending" && booking.customer_phone
                    ? ` · ${booking.customer_phone}`
                    : ""}
                </span>
              </div>
            )}

            {perspective !== "provider" && booking.provider_name && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <User className="h-4 w-4 shrink-0" />
                <span>
                  <span className="font-semibold text-foreground">{booking.provider_name}</span> is
                  taking care of this
                </span>
              </div>
            )}

            {booking.address && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {booking.address}
                  {booking.dropoff_address ? ` → ${booking.dropoff_address}` : ""}
                </span>
              </div>
            )}

            {booking.notes && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <StickyNote className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="italic">{booking.notes}</span>
              </div>
            )}
          </dl>

          {price && <p className="mt-3 text-lg font-bold">{price}</p>}
        </div>
      </div>

      {actions && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-border/60 pt-4">{actions}</div>
      )}
    </Card>
  );
}
