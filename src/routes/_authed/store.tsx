import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Minus, Plus, Search, ShoppingBag, ShoppingCart, Store, Trash2, Truck } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { productsQuery } from "@/lib/queries";
import { CUSTOMER_NAV } from "@/lib/nav";
import { PRODUCTS, PRODUCT_CATEGORY_LIST, formatMoney, pickTranslation } from "@/lib/domain";
import { useCart } from "@/lib/cart";
import { useT } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import { createCheckout, type ProductRow } from "@/rpc/store";

export const Route = createFileRoute("/_authed/store")({
  // Stripe sends cancellers back to /store?checkout=cancelled. Keep the key
  // optional so plain <Link to="/store"> elsewhere needn't pass a search prop.
  validateSearch: (s: Record<string, unknown>): { checkout?: "cancelled" } =>
    s.checkout === "cancelled" ? { checkout: "cancelled" } : {},
  component: StorePage,
});

type Fulfillment = "delivery" | "pickup";

function StorePage() {
  const { user } = Route.useRouteContext();
  const { checkout } = Route.useSearch();
  const { t, lang } = useT();
  const cart = useCart();

  const { data: products, isPending, error } = useQuery(productsQuery);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [cartOpen, setCartOpen] = useState(false);

  // A returning canceller lands with ?checkout=cancelled. Tell them once — their
  // cart is still here thanks to localStorage persistence — then move on.
  const cancelledNotified = useRef(false);
  useEffect(() => {
    if (checkout === "cancelled" && !cancelledNotified.current) {
      cancelledNotified.current = true;
      toast.info(t("store.paymentCancelled"));
    }
  }, [checkout, t]);

  // Only offer filter pills for categories that actually have stock on the shelf.
  const categories = useMemo(
    () => PRODUCT_CATEGORY_LIST.filter((c) => (products ?? []).some((p) => p.category === c)),
    [products],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (products ?? []).filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!needle) return true;
      const name = pickTranslation(p.name, p.name_ka, p.name_ru, lang).toLowerCase();
      const desc = pickTranslation(
        p.description ?? "",
        p.description_ka,
        p.description_ru,
        lang,
      ).toLowerCase();
      return name.includes(needle) || desc.includes(needle);
    });
  }, [products, query, category, lang]);

  const catalogueEmpty = !isPending && !error && (products?.length ?? 0) === 0;

  return (
    <DashboardShell user={user} nav={CUSTOMER_NAV}>
      <PageHeader
        title={t("store.title")}
        subtitle={t("store.subtitle")}
        action={
          <Button
            onClick={() => setCartOpen(true)}
            size="lg"
            className="relative rounded-full bg-primary hover:bg-primary/90"
            aria-label={t("store.cart")}
          >
            <ShoppingCart className="h-5 w-5" />
            {t("store.cart")}
            {cart.count > 0 && (
              <span className="ml-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary-foreground px-1.5 text-xs font-bold text-primary">
                {cart.count > 99 ? "99+" : cart.count}
              </span>
            )}
          </Button>
        }
      />

      {error && <EmptyState icon={ShoppingBag} title={t("store.title")} hint={error.message} />}

      {isPending && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="overflow-hidden rounded-3xl border-border/60 p-0">
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-10 w-full rounded-full" />
              </div>
            </Card>
          ))}
        </div>
      )}

      {catalogueEmpty && (
        <EmptyState
          icon={ShoppingBag}
          title="The shelves are being stocked"
          hint="We're busy filling the store with toys, treats and everything your friend deserves. Check back very soon."
        />
      )}

      {!isPending && !error && !catalogueEmpty && (
        <>
          <div className="mb-6 flex flex-col gap-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`${t("store.title")}…`}
                aria-label={t("store.title")}
                className="h-12 rounded-xl pl-11"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <CategoryPill active={category === "all"} onClick={() => setCategory("all")}>
                {t("common.all")}
              </CategoryPill>
              {categories.map((c) => (
                <CategoryPill key={c} active={category === c} onClick={() => setCategory(c)}>
                  {t(`categories.${c}`)}
                </CategoryPill>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Nothing matches that"
              hint="Try another search or a different category."
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} onOpenCart={() => setCartOpen(true)} />
              ))}
            </div>
          )}
        </>
      )}

      <CartSheet open={cartOpen} onOpenChange={setCartOpen} />
    </DashboardShell>
  );
}

function CategoryPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-4 py-2 text-sm font-semibold transition",
        active
          ? "border-primary bg-primary text-primary-foreground shadow-sm"
          : "border-border/60 bg-cream/60 text-muted-foreground hover:border-primary/40 hover:text-primary",
      )}
    >
      {children}
    </button>
  );
}

function ProductCard({ product, onOpenCart }: { product: ProductRow; onOpenCart: () => void }) {
  const { t, lang } = useT();
  const cart = useCart();

  const meta = PRODUCTS[product.category];
  const Icon = meta.icon;
  const name = pickTranslation(product.name, product.name_ka, product.name_ru, lang);
  const description = pickTranslation(
    product.description ?? "",
    product.description_ka,
    product.description_ru,
    lang,
  );
  const soldOut = product.stock <= 0;
  const inCart = cart.items.find((i) => i.productId === product.id)?.quantity ?? 0;

  const handleAdd = () => {
    cart.add(
      {
        productId: product.id,
        name,
        priceCents: product.price_cents,
        currency: product.currency,
        imageUrl: product.image_url,
        stock: product.stock,
      },
      1,
    );
    toast.success(`${name} added to your cart 🛍️`, {
      action: { label: t("store.cart"), onClick: onOpenCart },
    });
  };

  return (
    <Card className="flex h-full flex-col overflow-hidden rounded-3xl border-border/60 p-0 transition hover:shadow-[var(--shadow-soft)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-cream/60">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className={cn("flex h-full w-full items-center justify-center", meta.tile)}>
            <Icon className="h-14 w-14" />
          </div>
        )}
        <Badge
          variant="outline"
          className="absolute top-3 left-3 rounded-full border-transparent bg-background/85 backdrop-blur"
        >
          <Icon className="mr-1 h-3.5 w-3.5" />
          {t(`categories.${product.category}`)}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl">{name}</h3>
        {description && (
          <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{description}</p>
        )}

        <div className="mt-4 flex items-end justify-between gap-2">
          <span className="text-2xl font-bold text-primary">
            {formatMoney(product.price_cents)}
          </span>
          <span className="text-sm text-muted-foreground">
            {soldOut ? (
              <span className="font-semibold text-destructive">{t("store.outOfStock")}</span>
            ) : (
              `${product.stock} ${t("store.stock")}`
            )}
          </span>
        </div>

        <Button
          onClick={handleAdd}
          disabled={soldOut}
          className="mt-4 h-11 rounded-full bg-primary hover:bg-primary/90"
        >
          {soldOut ? (
            t("store.outOfStock")
          ) : (
            <>
              <Plus className="h-4 w-4" />
              {inCart > 0 ? `${t("store.addToCart")} · ${inCart}` : t("store.addToCart")}
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}

function CartSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useT();
  const cart = useCart();

  const [fulfillment, setFulfillment] = useState<Fulfillment>("delivery");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");

  const checkoutMutation = useMutation({
    mutationFn: () =>
      createCheckout({
        data: {
          items: cart.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          fulfillment,
          address: fulfillment === "delivery" ? address.trim() : undefined,
          phone: phone.trim() || undefined,
        },
      }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      // Hand the browser over to Stripe Checkout. A full navigation, not a
      // router push — the destination is another origin.
      window.location.href = result.url;
    },
    onError: () =>
      toast.error("We couldn't start checkout just now. Please try again in a moment."),
  });

  const placeOrder = () => {
    if (cart.items.length === 0) {
      toast.error(t("store.cartEmpty"));
      return;
    }
    if (fulfillment === "delivery" && !address.trim()) {
      toast.error(t("store.deliveryAddress"));
      return;
    }
    checkoutMutation.mutate();
  };

  const empty = cart.items.length === 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border/60 px-6 py-5 text-left">
          <SheetTitle className="flex items-center gap-2 text-2xl">
            <ShoppingCart className="h-5 w-5" />
            {t("store.cart")}
            {cart.count > 0 && (
              <Badge variant="secondary" className="rounded-full">
                {cart.count}
              </Badge>
            )}
          </SheetTitle>
        </SheetHeader>

        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
              <ShoppingBag className="h-8 w-8 text-primary" />
            </div>
            <div>
              <p className="text-lg font-semibold">{t("store.cartEmpty")}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add a few treats and they'll show up here.
              </p>
            </div>
            <Button className="rounded-full" variant="outline" onClick={() => onOpenChange(false)}>
              {t("store.title")}
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-border/60 overflow-y-auto px-6">
              {cart.items.map((item) => (
                <li key={item.productId} className="flex gap-3 py-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-cream/60">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <ShoppingBag className="h-6 w-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 truncate font-semibold">{item.name}</p>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => cart.remove(item.productId)}
                        aria-label={`${t("common.remove")} ${item.name}`}
                        className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <p className="text-sm text-muted-foreground">{formatMoney(item.priceCents)}</p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 rounded-full border border-border/60 p-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => cart.setQty(item.productId, item.quantity - 1)}
                          aria-label={`${t("store.quantity")} −`}
                          className="h-7 w-7 rounded-full"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="min-w-6 text-center text-sm font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={item.quantity >= item.stock}
                          onClick={() => cart.setQty(item.productId, item.quantity + 1)}
                          aria-label={`${t("store.quantity")} +`}
                          className="h-7 w-7 rounded-full"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <span className="font-semibold tabular-nums">
                        {formatMoney(item.priceCents * item.quantity)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="space-y-4 border-t border-border/60 px-6 py-5">
              <div>
                <p className="mb-2 text-sm font-semibold">{t("store.fulfillment")}</p>
                <div className="grid grid-cols-2 gap-2">
                  <FulfillmentTile
                    icon={Truck}
                    label={t("store.delivery")}
                    active={fulfillment === "delivery"}
                    onClick={() => setFulfillment("delivery")}
                  />
                  <FulfillmentTile
                    icon={Store}
                    label={t("store.pickup")}
                    active={fulfillment === "pickup"}
                    onClick={() => setFulfillment("pickup")}
                  />
                </div>
              </div>

              {fulfillment === "delivery" && (
                <div className="grid gap-3">
                  <div>
                    <Label htmlFor="cart-address" className="mb-2 block">
                      {t("store.deliveryAddress")}
                    </Label>
                    <Textarea
                      id="cart-address"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="123 Paw Street, Tbilisi"
                      required
                      className="min-h-20 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label htmlFor="cart-phone" className="mb-2 block">
                      Phone (optional)
                    </Label>
                    <Input
                      id="cart-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+995 555 12 34 56"
                      className="h-11 rounded-xl"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-border/60 pt-4 text-lg">
                <span className="font-semibold">{t("store.subtotal")}</span>
                <span className="font-bold tabular-nums">{formatMoney(cart.subtotalCents)}</span>
              </div>

              <Button
                onClick={placeOrder}
                disabled={checkoutMutation.isPending}
                className="h-12 w-full rounded-full bg-primary hover:bg-primary/90"
              >
                {checkoutMutation.isPending ? "Redirecting…" : t("store.placeOrder")}
              </Button>

              <p className="text-center text-xs text-muted-foreground">
                {t("misc.poweredByStripe")}
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function FulfillmentTile({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex flex-col items-center gap-2 rounded-2xl border p-4 text-center text-sm font-semibold transition",
        active
          ? "border-primary bg-primary/5 text-primary shadow-sm"
          : "border-border/60 bg-cream/40 text-muted-foreground hover:border-primary/40",
      )}
    >
      <Icon className="h-5 w-5" />
      {label}
    </button>
  );
}
