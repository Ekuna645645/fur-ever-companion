import type { NavItem } from "@/components/dashboard-shell";

// One definition per role. Labels are translation keys (see i18n dictionaries),
// resolved in DashboardShell so the nav is trilingual.

export const CUSTOMER_NAV: NavItem[] = [
  { to: "/app", labelKey: "nav.myBookings" },
  { to: "/app/book", labelKey: "nav.book" },
  { to: "/store", labelKey: "nav.store" },
  { to: "/app/orders", labelKey: "nav.myOrders" },
  { to: "/app/pets", labelKey: "nav.myPets" },
  { to: "/app/notifications", labelKey: "nav.notifications", unreadBadge: true },
  { to: "/app/partners", labelKey: "nav.partners" },
];

export const PROVIDER_NAV: NavItem[] = [
  { to: "/provider", labelKey: "nav.jobBoard" },
  { to: "/store", labelKey: "nav.store" },
  { to: "/app/notifications", labelKey: "nav.notifications", unreadBadge: true },
];

export const ADMIN_NAV: NavItem[] = [
  { to: "/admin", labelKey: "nav.overview" },
  { to: "/admin/users", labelKey: "nav.accounts" },
  { to: "/admin/bookings", labelKey: "nav.bookings" },
  { to: "/admin/orders", labelKey: "nav.orders" },
  { to: "/admin/products", labelKey: "nav.products" },
  { to: "/admin/partners", labelKey: "nav.partners" },
  { to: "/admin/support", labelKey: "nav.support" },
  { to: "/admin/messages", labelKey: "nav.messages" },
  { to: "/admin/activity", labelKey: "nav.activity" },
  // DashboardShell hides this from plain admins; only super admins see it.
  { to: "/admin/health", labelKey: "nav.health", superAdminOnly: true },
];

/** For operators who are not admins: they only get the support console. */
export const OPERATOR_NAV: NavItem[] = [
  { to: "/admin/support", labelKey: "nav.support" },
  { to: "/store", labelKey: "nav.store" },
  { to: "/app/notifications", labelKey: "nav.notifications", unreadBadge: true },
];
