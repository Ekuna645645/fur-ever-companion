import {
  Bell,
  Bone,
  Box,
  Car,
  Cookie,
  Footprints,
  GraduationCap,
  Headset,
  Heart,
  Home,
  Hospital,
  Package,
  PawPrint,
  Pill,
  Scissors,
  ServerCog,
  Shield,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Store,
  Syringe,
  Utensils,
  type LucideIcon,
} from "lucide-react";

/**
 * Anything that survives a JSON round trip.
 *
 * Server functions returning `unknown` fail TanStack Start's serializability
 * check at compile time, so activity metadata (a jsonb column) is typed as this
 * rather than Record<string, unknown>.
 */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

// Mirrors the enums in supabase/migrations. Keep in sync with the database —
// these strings are the wire format, not display text.
export type AppRole =
  | "super_admin"
  | "admin"
  | "operator"
  | "customer"
  | "pet_taxi_driver"
  | "pet_groomer"
  | "pet_sitter"
  | "pet_walker"
  | "pet_trainer"
  | "veterinarian"
  | "vet_clinic";
export type RoleStatus = "pending" | "approved" | "rejected";
export type ServiceType =
  | "pet_taxi"
  | "grooming"
  | "sitting"
  | "walking"
  | "training"
  | "vet_visit"
  | "clinic";
export type BookingStatus =
  | "pending"
  | "accepted"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "declined";

export const PROVIDER_ROLES = [
  "pet_taxi_driver",
  "pet_groomer",
  "pet_sitter",
  "pet_walker",
  "pet_trainer",
  "veterinarian",
  "vet_clinic",
] as const;
export type ProviderRole = (typeof PROVIDER_ROLES)[number];

export const isProviderRole = (role: AppRole): role is ProviderRole =>
  (PROVIDER_ROLES as readonly string[]).includes(role);

/** The one place that maps a provider role to the service they fulfil. */
export const SERVICE_FOR_ROLE: Record<ProviderRole, ServiceType> = {
  pet_taxi_driver: "pet_taxi",
  pet_groomer: "grooming",
  pet_sitter: "sitting",
  pet_walker: "walking",
  pet_trainer: "training",
  veterinarian: "vet_visit",
  vet_clinic: "clinic",
};

export const ROLE_FOR_SERVICE: Record<ServiceType, ProviderRole> = {
  pet_taxi: "pet_taxi_driver",
  grooming: "pet_groomer",
  sitting: "pet_sitter",
  walking: "pet_walker",
  training: "pet_trainer",
  vet_visit: "veterinarian",
  clinic: "vet_clinic",
};

type ServiceMeta = {
  label: string;
  tagline: string;
  icon: LucideIcon;
  /** Tailwind classes for the icon tile. Pulled from the landing page palette. */
  tile: string;
  /** Does this service need a pickup + drop-off pair? */
  needsRoute: boolean;
};

export const SERVICES: Record<ServiceType, ServiceMeta> = {
  pet_taxi: {
    label: "Pet Taxi",
    tagline: "Safe, comfy rides with pet-friendly drivers.",
    icon: Car,
    tile: "bg-primary/10 text-primary",
    needsRoute: true,
  },
  grooming: {
    label: "Grooming",
    tagline: "Bathing, trims and nails at trusted salons.",
    icon: Scissors,
    tile: "bg-secondary/10 text-secondary",
    needsRoute: false,
  },
  sitting: {
    label: "Pet Sitter",
    tagline: "Background-checked sitters, in your home.",
    icon: Home,
    tile: "bg-accent/20 text-foreground",
    needsRoute: false,
  },
  walking: {
    label: "Dog Walking",
    tagline: "Friendly walkers to stretch those legs.",
    icon: Footprints,
    tile: "bg-primary/10 text-primary",
    needsRoute: false,
  },
  training: {
    label: "Training",
    tagline: "Positive, force-free training at your pace.",
    icon: GraduationCap,
    tile: "bg-secondary/10 text-secondary",
    needsRoute: false,
  },
  vet_visit: {
    label: "Vet Visit",
    tagline: "A vet comes to you — less stress for your pet.",
    icon: Stethoscope,
    tile: "bg-accent/20 text-foreground",
    needsRoute: false,
  },
  clinic: {
    label: "Clinic Visit",
    tagline: "Book an appointment at a partner clinic.",
    icon: Hospital,
    tile: "bg-secondary/10 text-secondary",
    needsRoute: false,
  },
};

export const SERVICE_LIST = Object.keys(SERVICES) as ServiceType[];

type RoleMeta = {
  label: string;
  /** Shown on the signup form under each role option. */
  blurb: string;
  icon: LucideIcon;
  /** Where this role lands after logging in. */
  home: string;
};

export const ROLES: Record<AppRole, RoleMeta> = {
  super_admin: {
    label: "Super admin",
    blurb: "Everything an admin can do, plus the system-health console.",
    icon: ServerCog,
    home: "/admin",
  },
  admin: {
    label: "Admin",
    blurb: "Oversees accounts, approvals and every booking.",
    icon: Shield,
    home: "/admin",
  },
  operator: {
    label: "Support operator",
    blurb: "Answers customer questions in the support chat.",
    icon: Headset,
    home: "/admin/support",
  },
  customer: {
    label: "Pet parent",
    blurb: "Book services, shop the store, and care for your pets.",
    icon: PawPrint,
    home: "/app",
  },
  pet_taxi_driver: {
    label: "Pet taxi driver",
    blurb: "Drive pets to vets, salons and home again.",
    icon: Car,
    home: "/provider",
  },
  pet_groomer: {
    label: "Pet groomer",
    blurb: "Take grooming appointments from local pet parents.",
    icon: Scissors,
    home: "/provider",
  },
  pet_sitter: {
    label: "Pet sitter",
    blurb: "Look after pets while their humans are away.",
    icon: Home,
    home: "/provider",
  },
  pet_walker: {
    label: "Pet walker",
    blurb: "Take dogs out for walks around the neighbourhood.",
    icon: Footprints,
    home: "/provider",
  },
  pet_trainer: {
    label: "Pet trainer",
    blurb: "Run training sessions for local pets.",
    icon: GraduationCap,
    home: "/provider",
  },
  veterinarian: {
    label: "Veterinarian",
    blurb: "Provide vet visits at the pet's home.",
    icon: Stethoscope,
    home: "/provider",
  },
  vet_clinic: {
    label: "Vet clinic",
    blurb: "Accept clinic appointments from pet parents.",
    icon: Hospital,
    home: "/provider",
  },
};

/** The provider roles a partner can choose (multi-select) at signup. */
export const PARTNER_ROLES = [...PROVIDER_ROLES] as ProviderRole[];

type StatusMeta = { label: string; className: string };

export const BOOKING_STATUS: Record<BookingStatus, StatusMeta> = {
  pending: {
    label: "Looking for a pro",
    className: "bg-muted text-muted-foreground border-border",
  },
  accepted: { label: "Confirmed", className: "bg-secondary/15 text-secondary border-secondary/30" },
  in_progress: { label: "In progress", className: "bg-primary/15 text-primary border-primary/30" },
  completed: {
    label: "Completed",
    className: "bg-accent/25 text-accent-foreground border-accent/40",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-destructive/10 text-destructive border-destructive/25",
  },
  declined: {
    label: "Back in the pool",
    className: "bg-muted text-muted-foreground border-border",
  },
};

export const ROLE_STATUS: Record<RoleStatus, StatusMeta> = {
  pending: {
    label: "Awaiting approval",
    className: "bg-primary/15 text-primary border-primary/30",
  },
  approved: {
    label: "Approved",
    className: "bg-accent/25 text-accent-foreground border-accent/40",
  },
  rejected: {
    label: "Rejected",
    className: "bg-destructive/10 text-destructive border-destructive/25",
  },
};

/** Human-readable label for the admin activity feed. */
export function describeActivity(eventType: string): string {
  const known: Record<string, string> = {
    signup: "Created an account",
    login: "Logged in",
    logout: "Logged out",
    page_view: "Viewed a page",
    pet_added: "Added a pet",
    pet_removed: "Removed a pet",
    booking_started: "Started a booking",
    booking_created: "Placed a booking",
    booking_accepted: "Booking was accepted",
    booking_in_progress: "Booking started",
    booking_completed: "Booking completed",
    booking_cancelled: "Cancelled a booking",
    booking_declined: "Booking returned to the pool",
    profile_updated: "Updated their profile",
    role_approved: "Was approved as a provider",
    role_rejected: "Provider application rejected",
  };
  if (known[eventType]) return known[eventType];
  // Fall back to a readable version of an unknown event rather than a raw slug.
  return eventType.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

// --- Notifications, reminders and the partner directory --------------------

export type NotificationKind = "booking" | "account" | "reminder";
export type ReminderKind = "vaccine" | "meal" | "walk" | "grooming" | "vet" | "other";
export type PartnerKind = "veterinarian" | "salon" | "trainer" | "store" | "other";

export const REMINDERS: Record<ReminderKind, { label: string; icon: LucideIcon; tile: string }> = {
  vaccine: { label: "Vaccine", icon: Syringe, tile: "bg-secondary/10 text-secondary" },
  meal: { label: "Food", icon: Utensils, tile: "bg-primary/10 text-primary" },
  walk: { label: "Walk", icon: Footprints, tile: "bg-accent/20 text-accent-foreground" },
  grooming: { label: "Grooming", icon: Scissors, tile: "bg-secondary/10 text-secondary" },
  vet: { label: "Vet visit", icon: Stethoscope, tile: "bg-primary/10 text-primary" },
  other: { label: "Other", icon: Bell, tile: "bg-muted text-muted-foreground" },
};

export const REMINDER_LIST = Object.keys(REMINDERS) as ReminderKind[];

export const PARTNERS: Record<PartnerKind, { label: string; icon: LucideIcon; tile: string }> = {
  veterinarian: {
    label: "Veterinarian",
    icon: Stethoscope,
    tile: "bg-secondary/10 text-secondary",
  },
  salon: { label: "Salon", icon: Scissors, tile: "bg-primary/10 text-primary" },
  trainer: { label: "Trainer", icon: GraduationCap, tile: "bg-accent/20 text-accent-foreground" },
  store: { label: "Store", icon: Store, tile: "bg-secondary/10 text-secondary" },
  other: { label: "Partner", icon: Heart, tile: "bg-muted text-muted-foreground" },
};

export const PARTNER_LIST = Object.keys(PARTNERS) as PartnerKind[];

// --- Store, orders, chat, messaging ----------------------------------------

export type ProductCategory =
  | "toy"
  | "treat"
  | "medicine"
  | "accessory"
  | "cage"
  | "decoration"
  | "food"
  | "other";
export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "fulfilling"
  | "ready"
  | "completed"
  | "cancelled"
  | "refunded";
export type FulfillmentMethod = "delivery" | "pickup";
export type ChatStatus = "open" | "closed";
export type MessageChannel = "sms" | "whatsapp";
export type MessageStatus = "queued" | "sent" | "failed" | "simulated" | "skipped";

export const PRODUCTS: Record<ProductCategory, { label: string; icon: LucideIcon; tile: string }> =
  {
    toy: { label: "Toys", icon: Bone, tile: "bg-primary/10 text-primary" },
    treat: { label: "Treats", icon: Cookie, tile: "bg-secondary/10 text-secondary" },
    medicine: { label: "Medicine", icon: Pill, tile: "bg-accent/20 text-accent-foreground" },
    accessory: { label: "Accessories", icon: ShoppingBag, tile: "bg-primary/10 text-primary" },
    cage: { label: "Cages", icon: Box, tile: "bg-secondary/10 text-secondary" },
    decoration: {
      label: "Decorations",
      icon: Sparkles,
      tile: "bg-accent/20 text-accent-foreground",
    },
    food: { label: "Food", icon: Utensils, tile: "bg-primary/10 text-primary" },
    other: { label: "Other", icon: Package, tile: "bg-muted text-muted-foreground" },
  };

export const PRODUCT_CATEGORY_LIST = Object.keys(PRODUCTS) as ProductCategory[];

export const ORDER_STATUS: Record<OrderStatus, StatusMeta> = {
  pending_payment: {
    label: "Awaiting payment",
    className: "bg-muted text-muted-foreground border-border",
  },
  paid: { label: "Paid", className: "bg-secondary/15 text-secondary border-secondary/30" },
  fulfilling: { label: "Preparing", className: "bg-primary/15 text-primary border-primary/30" },
  ready: { label: "Ready", className: "bg-primary/15 text-primary border-primary/30" },
  completed: {
    label: "Completed",
    className: "bg-accent/25 text-accent-foreground border-accent/40",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-destructive/10 text-destructive border-destructive/25",
  },
  refunded: {
    label: "Refunded",
    className: "bg-destructive/10 text-destructive border-destructive/25",
  },
};

/** Pick the best translation for admin-entered product text, with EN fallback. */
export function pickTranslation(
  base: string,
  ka: string | null | undefined,
  ru: string | null | undefined,
  lang: string,
): string {
  if (lang === "ka" && ka) return ka;
  if (lang === "ru" && ru) return ru;
  return base;
}

/** "in 2 days", "today at 6:00 PM", "3 days ago" — the mockup's reminder voice. */
export function relativeWhen(iso: string): string {
  const target = new Date(iso).getTime();
  const diffMs = target - Date.now();
  const day = 86_400_000;
  const days = Math.round(diffMs / day);

  const time = new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  if (Math.abs(diffMs) < day && new Date(iso).getDate() === new Date().getDate()) {
    return `today at ${time}`;
  }
  if (days === 1) return `tomorrow at ${time}`;
  if (days === -1) return `yesterday at ${time}`;
  if (days > 1 && days <= 14) return `in ${days} days`;
  if (days < -1 && days >= -14) return `${Math.abs(days)} days ago`;

  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: days > 300 || days < -300 ? "numeric" : undefined,
  });
}

export function isOverdue(iso: string, doneAt: string | null): boolean {
  return !doneAt && new Date(iso).getTime() < Date.now();
}

export function petEmoji(species?: string | null): string {
  const s = (species ?? "").toLowerCase();
  if (s.includes("cat")) return "🐱";
  if (s.includes("bird") || s.includes("parrot")) return "🐦";
  if (s.includes("rabbit") || s.includes("bunny")) return "🐰";
  if (s.includes("hamster") || s.includes("guinea")) return "🐹";
  return "🐶";
}

export function formatMoney(cents?: number | null): string | null {
  if (cents == null) return null;
  return `$${(cents / 100).toFixed(2)}`;
}
