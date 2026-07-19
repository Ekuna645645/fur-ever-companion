import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Package, Search, Store, TriangleAlert, Truck } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { allOrdersQuery } from "@/lib/queries";
import { ADMIN_NAV } from "@/lib/nav";
import { ORDER_STATUS, formatMoney, type OrderStatus } from "@/lib/domain";
import { setOrderStatus, type OrderRow } from "@/rpc/store";
import { useT } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/orders")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    // Past this guard the user is guaranteed admin and never null.
    return { user: context.user };
  },
  component: AdminOrders,
});

const STATUS_KEYS = Object.keys(ORDER_STATUS) as OrderStatus[];

/** Radix Select reserves "" for the placeholder, so "all" is the every-row value. */
const ALL = "all";

/**
 * The statuses setOrderStatus will accept — "pending_payment" is deliberately
 * absent (only Stripe moves an order into or out of that state).
 */
type SettableStatus = Exclude<OrderStatus, "pending_payment">;

/**
 * The moves an admin can make from a given status. "paid" is never on the list —
 * marking an order paid is Stripe's job, not ours. Terminal states (cancelled,
 * refunded) offer nothing further; a completed order can still be refunded.
 */
const NEXT_STATUS: Record<OrderStatus, SettableStatus[]> = {
  pending_payment: ["cancelled"],
  paid: ["fulfilling", "ready", "completed", "cancelled", "refunded"],
  fulfilling: ["ready", "completed", "cancelled", "refunded"],
  ready: ["completed", "cancelled", "refunded"],
  completed: ["refunded"],
  cancelled: [],
  refunded: [],
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function AdminOrders() {
  const { user } = Route.useRouteContext();
  const { t } = useT();
  const { data, isPending, error } = useQuery(allOrdersQuery);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>(ALL);

  const all = useMemo(() => data ?? [], [data]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return all.filter((order) => {
      if (status !== ALL && order.status !== status) return false;
      if (!needle) return true;
      return [order.ref, order.customer_name, order.customer_email]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(needle));
    });
  }, [all, search, status]);

  /** Counts come off the unfiltered list, so the strip stays a stable overview. */
  const counts = useMemo(() => {
    const tally = Object.fromEntries(STATUS_KEYS.map((key) => [key, 0])) as Record<
      OrderStatus,
      number
    >;
    for (const order of all) tally[order.status] += 1;
    return tally;
  }, [all]);

  const filtersActive = search.trim() !== "" || status !== ALL;

  const clearFilters = () => {
    setSearch("");
    setStatus(ALL);
  };

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title={t("nav.orders")}
        subtitle="Every store order, from checkout to doorstep 🐾"
      />

      {error && (
        <Alert variant="destructive" className="rounded-3xl">
          <TriangleAlert className="h-4 w-4" />
          <AlertTitle>We couldn't fetch the orders</AlertTitle>
          <AlertDescription>
            Something went wrong on our side. Give it a moment and refresh — every order is safely
            on file.
          </AlertDescription>
        </Alert>
      )}

      {isPending && !error && (
        <>
          <Skeleton className="mb-6 h-12 rounded-xl" />
          <Skeleton className="h-96 rounded-3xl" />
        </>
      )}

      {!isPending && !error && (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by reference, name or email…"
                aria-label="Search orders"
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
                    {ORDER_STATUS[key].label}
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
              const meta = ORDER_STATUS[key];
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
              {all.length === 1 ? "order" : "orders"}
            </p>
            {filtersActive && (
              <Button variant="outline" size="sm" className="rounded-full" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Package}
              title={all.length === 0 ? "No orders yet" : "Nothing matches those filters"}
              hint={
                all.length === 0
                  ? "The moment a pet parent checks out from the store, their order will land right here."
                  : "Try a different reference, name or email — or loosen the status filter."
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
            <Card className="overflow-hidden rounded-3xl border-border/60 p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Reference</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Fulfilment</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead className="text-right">Subtotal</TableHead>
                      <TableHead>Placed</TableHead>
                      <TableHead className="text-right">Update</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((order) => (
                      <OrderTableRow key={order.id} order={order} />
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </>
      )}
    </DashboardShell>
  );
}

function OrderTableRow({ order }: { order: OrderRow }) {
  const queryClient = useQueryClient();
  const meta = ORDER_STATUS[order.status];
  const nextOptions = NEXT_STATUS[order.status];
  const isDelivery = order.fulfillment === "delivery";

  const update = useMutation({
    mutationFn: (status: SettableStatus) => setOrderStatus({ data: { orderId: order.id, status } }),
    onSuccess: (result, status) => {
      if (!result.ok) return toast.error(result.message);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success(`${order.ref} → ${ORDER_STATUS[status].label}`);
    },
    onError: () => toast.error("We couldn't update that order just now. Please try again."),
  });

  const itemCount = order.item_count ?? 0;
  const totalQty = order.total_qty ?? 0;

  return (
    <TableRow>
      <TableCell>
        <span className="font-mono text-sm font-semibold">{order.ref}</span>
      </TableCell>

      <TableCell className="max-w-[14rem]">
        <p className="truncate font-semibold">{order.customer_name ?? "Pet parent"}</p>
        {order.customer_email && (
          <p className="truncate text-sm text-muted-foreground">{order.customer_email}</p>
        )}
      </TableCell>

      <TableCell>
        <Badge variant="outline" className={cn("rounded-full whitespace-nowrap", meta.className)}>
          {meta.label}
        </Badge>
      </TableCell>

      <TableCell className="max-w-[13rem]">
        <p className="flex items-center gap-1.5 font-medium">
          {isDelivery ? (
            <Truck className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <Store className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
          {isDelivery ? "Delivery" : "Pickup"}
        </p>
        {isDelivery && order.address && (
          <p className="truncate text-sm text-muted-foreground">{order.address}</p>
        )}
      </TableCell>

      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
        {itemCount} {itemCount === 1 ? "item" : "items"}
        {totalQty > 0 && <span className="text-muted-foreground/70"> · {totalQty} qty</span>}
      </TableCell>

      <TableCell className="text-right font-semibold whitespace-nowrap">
        {formatMoney(order.subtotal_cents)}
      </TableCell>

      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
        {formatDate(order.created_at)}
      </TableCell>

      <TableCell className="text-right">
        {nextOptions.length === 0 ? (
          <span className="text-sm text-muted-foreground">—</span>
        ) : (
          // A controlled value of "" keeps the trigger on its placeholder: this
          // is an action menu, not a bound field. Picking an item fires the move.
          <Select
            value=""
            disabled={update.isPending}
            onValueChange={(v) => update.mutate(v as SettableStatus)}
          >
            <SelectTrigger
              aria-label={`Update status for ${order.ref}`}
              className="ml-auto h-9 w-40 rounded-full"
            >
              <SelectValue placeholder="Update status" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {nextOptions.map((key) => (
                <SelectItem key={key} value={key}>
                  {ORDER_STATUS[key].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </TableCell>
    </TableRow>
  );
}
