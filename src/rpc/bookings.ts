import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireUser } from "./guards";
import { flushOutboxInternal } from "./messaging";
import type { BookingStatus, ServiceType } from "@/lib/domain";

export type BookingRow = {
  id: string;
  ref: string;
  service: ServiceType;
  status: BookingStatus;
  scheduled_for: string;
  address: string | null;
  dropoff_address: string | null;
  notes: string | null;
  price_cents: number | null;
  created_at: string;
  accepted_at: string | null;
  completed_at: string | null;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  provider_id: string | null;
  provider_name: string | null;
  provider_email: string | null;
  pet_id: string | null;
  pet_name: string | null;
  pet_species: string | null;
  pet_breed: string | null;
  pet_age_years: number | null;
  pet_notes: string | null;
};

const BOOKING_FIELDS =
  "id, ref, service, status, scheduled_for, address, dropoff_address, notes, price_cents, " +
  "created_at, accepted_at, completed_at, customer_id, customer_name, customer_email, " +
  "customer_phone, provider_id, provider_name, provider_email, pet_id, pet_name, " +
  "pet_species, pet_breed, pet_age_years, pet_notes";

/** The customer's own bookings. */
export const listMyBookings = createServerFn({ method: "GET" }).handler(
  async (): Promise<BookingRow[]> => {
    const { supabase, user } = await requireUser();

    const { data, error } = await supabase
      .from("booking_overview")
      .select(BOOKING_FIELDS)
      .eq("customer_id", user.id)
      .order("scheduled_for", { ascending: false });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as BookingRow[];
  },
);

const newBooking = z.object({
  service: z.enum([
    "pet_taxi",
    "grooming",
    "sitting",
    "walking",
    "training",
    "vet_visit",
    "clinic",
  ]),
  petId: z.string().uuid().nullable(),
  scheduledFor: z.string().min(1, "Pick a date and time."),
  address: z.string().optional(),
  dropoffAddress: z.string().optional(),
  notes: z.string().optional(),
});

export const createBooking = createServerFn({ method: "POST" })
  .validator(newBooking)
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { data: row, error } = await supabase
      .from("bookings")
      .insert({
        customer_id: user.id,
        pet_id: data.petId,
        service: data.service,
        scheduled_for: new Date(data.scheduledFor).toISOString(),
        address: data.address || null,
        dropoff_address: data.dropoffAddress || null,
        notes: data.notes || null,
        // status/provider_id are left at their defaults: the INSERT policy only
        // permits pending + unassigned, which is what puts the job in the pool.
      })
      .select("id, ref")
      .single();

    if (error) return { ok: false as const, message: error.message };

    // The DB trigger enqueued a booking SMS/WhatsApp; nudge the sender to flush
    // it. Fire-and-forget — a messaging hiccup must never fail the booking.
    void flushOutboxInternal().catch(() => {});

    return { ok: true as const, id: row.id as string, ref: row.ref as string };
  });

/**
 * The provider's job pool.
 *
 * There is no service filter in this query on purpose. The RLS policy
 * "bookings: provider reads pool and own jobs" only exposes pending rows whose
 * service matches a role the caller is *approved* for, so a groomer asking for
 * pending bookings simply cannot see taxi jobs. Filtering here as well would be
 * duplicating the rule in a place that can drift from it.
 */
export const listAvailableJobs = createServerFn({ method: "GET" }).handler(
  async (): Promise<BookingRow[]> => {
    const { supabase } = await requireUser();

    const { data, error } = await supabase
      .from("booking_overview")
      .select(BOOKING_FIELDS)
      .eq("status", "pending")
      .order("scheduled_for", { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as BookingRow[];
  },
);

/** Jobs this provider has already claimed. */
export const listMyJobs = createServerFn({ method: "GET" }).handler(
  async (): Promise<BookingRow[]> => {
    const { supabase, user } = await requireUser();

    const { data, error } = await supabase
      .from("booking_overview")
      .select(BOOKING_FIELDS)
      .eq("provider_id", user.id)
      .order("scheduled_for", { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as BookingRow[];
  },
);

/**
 * Claim a job. Two providers can press Accept on the same card at the same
 * moment; accept_booking() resolves that in the database with a conditional
 * UPDATE, so exactly one wins and the other gets a clean "already taken".
 */
export const acceptJob = createServerFn({ method: "POST" })
  .validator(z.object({ bookingId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireUser();

    const { error } = await supabase.rpc("accept_booking", { _booking_id: data.bookingId });

    if (error) return { ok: false as const, message: error.message };
    // Accepting enqueued a "your pro accepted" message — send it.
    void flushOutboxInternal().catch(() => {});
    return { ok: true as const };
  });

export const setBookingStatus = createServerFn({ method: "POST" })
  .validator(
    z.object({
      bookingId: z.string().uuid(),
      status: z.enum(["in_progress", "completed", "cancelled", "declined"]),
      note: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { supabase } = await requireUser();

    const { error } = await supabase.rpc("update_booking_status", {
      _booking_id: data.bookingId,
      _status: data.status,
      _note: data.note ?? null,
    });

    if (error) return { ok: false as const, message: error.message };
    // Completion (and other transitions) may have enqueued a message — send it.
    void flushOutboxInternal().catch(() => {});
    return { ok: true as const };
  });

export type BookingEvent = {
  id: number;
  from_status: BookingStatus | null;
  to_status: BookingStatus;
  note: string | null;
  created_at: string;
};

/** The status timeline for one booking, for the detail view. */
export const listBookingEvents = createServerFn({ method: "GET" })
  .validator(z.object({ bookingId: z.string().uuid() }))
  .handler(async ({ data }): Promise<BookingEvent[]> => {
    const { supabase } = await requireUser();

    const { data: rows, error } = await supabase
      .from("booking_events")
      .select("id, from_status, to_status, note, created_at")
      .eq("booking_id", data.bookingId)
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as BookingEvent[];
  });
