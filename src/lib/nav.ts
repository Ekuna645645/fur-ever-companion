import type { NavItem } from "@/components/dashboard-shell";

// One definition per role. These used to be copy-pasted into every page, which
// meant adding a nav item was a nine-file change that silently half-landed.

export const CUSTOMER_NAV: NavItem[] = [
  { to: "/app", label: "My bookings" },
  { to: "/app/book", label: "Book a service" },
  { to: "/app/pets", label: "My pets" },
  { to: "/app/notifications", label: "Notifications", unreadBadge: true },
  { to: "/app/partners", label: "Partners" },
];

export const PROVIDER_NAV: NavItem[] = [
  { to: "/provider", label: "Job board" },
  { to: "/app/notifications", label: "Notifications", unreadBadge: true },
];

export const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/users", label: "Accounts" },
  { to: "/admin/bookings", label: "Bookings" },
  { to: "/admin/partners", label: "Partners" },
  { to: "/admin/activity", label: "Activity" },
  // DashboardShell hides this from plain admins; only super admins see it.
  { to: "/admin/health", label: "System health", superAdminOnly: true },
];
