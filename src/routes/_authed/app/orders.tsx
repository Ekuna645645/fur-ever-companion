import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronDown,
  Loader2,
  Package,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { myOrdersQuery, orderQuery } from "@/lib/queries";
import { CUSTOMER_NAV } from "@/lib/nav";
import { ORDER_STATUS, formatMoney } from "@/lib/domain";
import { useT } from "@/lib/i18n/context";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { cancelMyOrder, confirmCheckout, type OrderRow } from "@/rpc/store";

export const Route = createFileRoute("/_authed/app/orders")({
  // Stripe redirects back to /app/orders?checkout=success&session_id=… . Accept
  // only those two string params; anything else is dropped so the URL stays clean.
  validateSearch: (s: Record<string, unknown>): { checkout?: string; session_id?: string } => {
    const checkout = typeof s.checkout === "string" ? s.checkout : undefined;
    const session_id = typeof s.session_id === "string" ? s.session_id : undefined;
    return {
      ...(checkout ? { checkout } : {}),
      ...(session_id ? { session_id } : {}),
    };
  },
  component: OrdersPage,
});

function OrdersPage() {
  const { user } = Route.useRouteContext();
  const { t, lang } = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const cart = useCart();
  const search = Route.useSearch();

  const { data: orders, isPending, error } = useQuery(myOrdersQuery);

  // Confirm the Stripe session exactly once, no matter how many times React
  // re-runs the effect. The ref guards against a double-confirm; the server
  // re-verifies payment with Stripe regardless, so this is just good manners.
  const confirmedRef = useRef(false);

  const confirmMutation = useMutation({
    mutationFn: (sessionId: string) => confirmCheckout({ data: { sessionId } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
      } else {
        cart.clear();
        queryClient.invalidateQueries({ queryKey: ["orders"] });
        toast.success(t("store.paymentSuccess"));
      }
      // A definitive answer from Stripe (paid or genuinely not paid): strip the
      // params so a refresh doesn't re-run it.
      router.navigate({ to: "/app/orders", replace: true });
    },
    // A THROWN error (network blip verifying with Stripe) — keep the params so a
    // page refresh retries. The card may already be charged; we must not strand
    // a paid order by clearing the only way to reconfirm it.
    onError: () => {
      toast.error("We couldn't confirm your payment just now. Refresh in a moment to retry.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => cancelMyOrder({ data: { orderId } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success("Order cancelled.");
    },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    if (confirmedRef.current) return;
    if (search.checkout === "success" && search.session_id) {
      confirmedRef.current = true;
      confirmMutation.mutate(search.session_id);
    }
    // Fire once when the redirect params are present; mutate is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.checkout, search.session_id]);

  // The /_authed guard bounces anyone signed out, so this never renders empty.
  if (!user) return null;

  return (
    <DashboardShell user={user} nav={CUSTOMER_NAV}>
      <PageHeader
        title={t("store.myOrders")}
        subtitle="Everything you've ordered from the store, newest first."
        action={
          <Button asChild size="lg" className="rounded-full bg-primary hover:bg-primary/90">
            <Link to="/store">
              <ShoppingBag className="h-5 w-5" /> {t("store.title")}
            </Link>
          </Button>
        }
      />

      {confirmMutation.isPending && (
        <Alert className="mb-6 rounded-2xl border-secondary/30 bg-secondary/10">
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertTitle>Confirming your payment…</AlertTitle>
          <AlertDescription>Hang tight — this only takes a moment.</AlertDescription>
        </Alert>
      )}

      {isPending && (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="rounded-3xl border-border/60 p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-4 w-28" />
                </div>
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
              <Skeleton className="mt-5 h-4 w-2/3" />
            </Card>
          ))}
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertTitle>We couldn't fetch your orders</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      {orders && orders.length === 0 && (
        <EmptyState
          icon={Package}
          title={t("store.noOrders")}
          hint="When you order treats, toys or food from the store, they'll show up here."
          action={
            <Button asChild className="rounded-full bg-primary hover:bg-primary/90">
              <Link to="/store">
                <ShoppingBag className="h-4 w-4" /> {t("store.title")}
              </Link>
            </Button>
          }
        />
      )}

      {orders && orders.length > 0 && (
        <ul className="space-y-4">
          {orders.map((order) => (
            <li key={order.id}>
              <OrderCard order={order} lang={lang} />
              {order.status === "pending_payment" && (
                <div className="mt-2 flex justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-full text-muted-foreground hover:text-destructive"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate(order.id)}
                  >
                    Cancel unpaid order
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}

function OrderCard({ order, lang }: { order: OrderRow; lang: string }) {
  const { t } = useT();
  const [expanded, setExpanded] = useState(false);

  const status = ORDER_STATUS[order.status];
  const isDelivery = order.fulfillment === "delivery";
  const FulfillmentIcon = isDelivery ? Truck : Store;
  const units = order.total_qty ?? order.item_count ?? 0;

  // Line items are fetched lazily — only once the card is opened.
  const { data: detail, isPending: detailPending } = useQuery({
    ...orderQuery(order.id),
    enabled: expanded,
  });

  return (
    <Card className="overflow-hidden rounded-3xl border-border/60 transition hover:shadow-[var(--shadow-soft)]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={`Order ${order.ref}`}
        className="flex w-full items-start justify-between gap-4 p-6 text-left"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("store.orderRef")}
            </span>
            <span className="font-mono text-sm font-semibold">{order.ref}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 shrink-0" />
              {formatDate(order.created_at, lang)}
            </span>
            <span className="flex items-center gap-1.5">
              <FulfillmentIcon className="h-4 w-4 shrink-0" />
              {isDelivery ? t("store.delivery") : t("store.pickup")}
            </span>
            <span className="flex items-center gap-1.5">
              <ShoppingBag className="h-4 w-4 shrink-0" />
              {units} {units === 1 ? "item" : "items"}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <Badge variant="outline" className={cn("rounded-full", status.className)}>
            {status.label}
          </Badge>
          <span className="text-lg font-bold">{formatMoney(order.subtotal_cents)}</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform",
              expanded && "rotate-180",
            )}
            aria-hidden="true"
          />
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border/60 bg-cream/40 px-6 py-4">
          {detailPending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading items…
            </div>
          )}

          {!detailPending && detail && detail.items.length > 0 && (
            <ul className="divide-y divide-border/60">
              {detail.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{item.name_snapshot}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatMoney(item.unit_price_cents)} × {item.quantity}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold">
                    {formatMoney(item.unit_price_cents * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {!detailPending && detail && detail.items.length === 0 && (
            <p className="text-sm text-muted-foreground">No item details available.</p>
          )}

          {(order.address || order.phone) && (
            <div className="mt-4 border-t border-border/60 pt-3 text-sm text-muted-foreground">
              {order.address && (
                <p>
                  <span className="font-medium text-foreground">{t("store.deliveryAddress")}:</span>{" "}
                  {order.address}
                </p>
              )}
              {order.phone && (
                <p className="mt-0.5">
                  <span className="font-medium text-foreground">Phone:</span> {order.phone}
                </p>
              )}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
            <span className="font-semibold">{t("store.subtotal")}</span>
            <span className="text-lg font-bold">{formatMoney(order.subtotal_cents)}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

/** A friendly, locale-aware order date — "19 Jul 2026". */
function formatDate(iso: string, lang: string): string {
  return new Date(iso).toLocaleDateString(lang, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
