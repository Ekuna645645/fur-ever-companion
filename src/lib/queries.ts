import { queryOptions } from "@tanstack/react-query";

import { listAvailableJobs, listBookingEvents, listMyBookings, listMyJobs } from "@/rpc/bookings";
import { listMyPets } from "@/rpc/pets";
import {
  getAdminStats,
  getUserDetail,
  listAllBookings,
  listPendingApprovals,
  listRecentActivity,
  listUsers,
} from "@/rpc/admin";
import { countUnread, listNotifications, listReminders } from "@/rpc/notifications";
import { listAllPartners, listPartners } from "@/rpc/partners";
import { getHealthReport } from "@/rpc/health";
import { getOrder, listAllOrders, listAllProducts, listMyOrders, listProducts } from "@/rpc/store";
import { getMessages, listConversations, listMyConversations } from "@/rpc/chat";
import { listOutbox } from "@/rpc/messaging";

// Every route reads its data through one of these. Keeping the query keys in a
// single file is what makes invalidation predictable: a mutation invalidates a
// key it can see, not a string it guessed.

export const myBookingsQuery = queryOptions({
  queryKey: ["bookings", "mine"],
  queryFn: () => listMyBookings(),
});

export const myPetsQuery = queryOptions({
  queryKey: ["pets", "mine"],
  queryFn: () => listMyPets(),
});

export const bookingEventsQuery = (bookingId: string) =>
  queryOptions({
    queryKey: ["bookings", "events", bookingId],
    queryFn: () => listBookingEvents({ data: { bookingId } }),
  });

/**
 * The job pool is the one screen where staleness costs money: two providers
 * staring at a job that one of them already took. Poll it.
 */
export const availableJobsQuery = queryOptions({
  queryKey: ["jobs", "pool"],
  queryFn: () => listAvailableJobs(),
  refetchInterval: 15_000,
  refetchOnWindowFocus: true,
});

export const myJobsQuery = queryOptions({
  queryKey: ["jobs", "mine"],
  queryFn: () => listMyJobs(),
});

export const adminStatsQuery = queryOptions({
  queryKey: ["admin", "stats"],
  queryFn: () => getAdminStats(),
});

export const adminUsersQuery = queryOptions({
  queryKey: ["admin", "users"],
  queryFn: () => listUsers(),
});

export const adminApprovalsQuery = queryOptions({
  queryKey: ["admin", "approvals"],
  queryFn: () => listPendingApprovals(),
});

export const adminBookingsQuery = queryOptions({
  queryKey: ["admin", "bookings"],
  queryFn: () => listAllBookings(),
});

export const adminActivityQuery = queryOptions({
  queryKey: ["admin", "activity"],
  queryFn: () => listRecentActivity(),
  refetchInterval: 30_000,
});

export const userDetailQuery = (userId: string) =>
  queryOptions({
    queryKey: ["admin", "user", userId],
    queryFn: () => getUserDetail({ data: { userId } }),
  });

export const notificationsQuery = queryOptions({
  queryKey: ["notifications", "list"],
  queryFn: () => listNotifications(),
});

/** Feeds the unread dot in the nav, so it polls. */
export const unreadCountQuery = queryOptions({
  queryKey: ["notifications", "unread"],
  queryFn: () => countUnread(),
  refetchInterval: 30_000,
  refetchOnWindowFocus: true,
});

export const remindersQuery = queryOptions({
  queryKey: ["reminders", "mine"],
  queryFn: () => listReminders(),
});

/** Active partners only — used by the public landing page and the customer view. */
export const partnersQuery = queryOptions({
  queryKey: ["partners", "active"],
  queryFn: () => listPartners(),
});

/** Admin view, including de-activated partners. */
export const allPartnersQuery = queryOptions({
  queryKey: ["partners", "all"],
  queryFn: () => listAllPartners(),
});

/** Super-admin system health. Polls, since it is a live console. */
export const healthQuery = queryOptions({
  queryKey: ["health"],
  queryFn: () => getHealthReport(),
  refetchInterval: 15_000,
  refetchOnWindowFocus: true,
});

// --- Store ------------------------------------------------------------------

export const productsQuery = queryOptions({
  queryKey: ["products", "active"],
  queryFn: () => listProducts(),
});

export const allProductsQuery = queryOptions({
  queryKey: ["products", "all"],
  queryFn: () => listAllProducts(),
});

export const myOrdersQuery = queryOptions({
  queryKey: ["orders", "mine"],
  queryFn: () => listMyOrders(),
});

export const orderQuery = (orderId: string) =>
  queryOptions({
    queryKey: ["orders", "one", orderId],
    queryFn: () => getOrder({ data: { orderId } }),
  });

export const allOrdersQuery = queryOptions({
  queryKey: ["orders", "all"],
  queryFn: () => listAllOrders(),
});

// --- Support chat -----------------------------------------------------------

export const myConversationsQuery = queryOptions({
  queryKey: ["chat", "mine"],
  queryFn: () => listMyConversations(),
});

export const messagesQuery = (conversationId: string) =>
  queryOptions({
    queryKey: ["chat", "messages", conversationId],
    queryFn: () => getMessages({ data: { conversationId } }),
  });

export const conversationsQuery = (status: "open" | "closed" | "all") =>
  queryOptions({
    queryKey: ["chat", "console", status],
    queryFn: () => listConversations({ data: { status } }),
    refetchInterval: 20_000,
  });

// --- Messaging outbox (admin) -----------------------------------------------

export const outboxQuery = queryOptions({
  queryKey: ["outbox"],
  queryFn: () => listOutbox(),
});
