import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { z } from "zod";

import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, requireUser } from "./guards";
import { createCheckoutSession, getCheckoutSession, stripeConfigured } from "@/lib/stripe";
import type { OrderStatus, ProductCategory } from "@/lib/domain";

export type ProductRow = {
  id: string;
  category: ProductCategory;
  name: string;
  name_ka: string | null;
  name_ru: string | null;
  description: string | null;
  description_ka: string | null;
  description_ru: string | null;
  price_cents: number;
  currency: string;
  stock: number;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
};

export type OrderItemRow = {
  id: string;
  product_id: string | null;
  name_snapshot: string;
  unit_price_cents: number;
  quantity: number;
};

export type OrderRow = {
  id: string;
  ref: string;
  customer_id: string;
  status: OrderStatus;
  fulfillment: "delivery" | "pickup";
  address: string | null;
  phone: string | null;
  notes: string | null;
  subtotal_cents: number;
  currency: string;
  created_at: string;
  paid_at: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  item_count?: number;
  total_qty?: number;
};

const PRODUCT_FIELDS =
  "id, category, name, name_ka, name_ru, description, description_ka, description_ru, " +
  "price_cents, currency, stock, image_url, is_active, created_at";
const ORDER_FIELDS =
  "id, ref, customer_id, status, fulfillment, address, phone, notes, subtotal_cents, currency, created_at, paid_at";
const ORDER_OVERVIEW_FIELDS =
  ORDER_FIELDS + ", customer_name, customer_email, item_count, total_qty";

// --- Products ---------------------------------------------------------------

export const listProducts = createServerFn({ method: "GET" }).handler(
  async (): Promise<ProductRow[]> => {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("products")
      .select(PRODUCT_FIELDS)
      .eq("is_active", true)
      .order("category", { ascending: true })
      .order("name", { ascending: true });
    if (error) return [];
    return (data ?? []) as unknown as ProductRow[];
  },
);

export const listAllProducts = createServerFn({ method: "GET" }).handler(
  async (): Promise<ProductRow[]> => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from("products")
      .select(PRODUCT_FIELDS)
      .order("is_active", { ascending: false })
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as ProductRow[];
  },
);

const productInput = z.object({
  category: z.enum([
    "toy",
    "treat",
    "medicine",
    "accessory",
    "cage",
    "decoration",
    "food",
    "other",
  ]),
  name: z.string().min(1, "A product needs a name."),
  nameKa: z.string().optional(),
  nameRu: z.string().optional(),
  description: z.string().optional(),
  descriptionKa: z.string().optional(),
  descriptionRu: z.string().optional(),
  priceCents: z.number().int().min(0),
  stock: z.number().int().min(0),
  imageUrl: z.string().optional(),
  isActive: z.boolean(),
});

function productRow(data: z.infer<typeof productInput>) {
  return {
    category: data.category,
    name: data.name,
    name_ka: data.nameKa || null,
    name_ru: data.nameRu || null,
    description: data.description || null,
    description_ka: data.descriptionKa || null,
    description_ru: data.descriptionRu || null,
    price_cents: data.priceCents,
    stock: data.stock,
    image_url: data.imageUrl || null,
    is_active: data.isActive,
  };
}

export const createProduct = createServerFn({ method: "POST" })
  .validator(productInput)
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.from("products").insert(productRow(data));
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

export const updateProduct = createServerFn({ method: "POST" })
  .validator(productInput.extend({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.from("products").update(productRow(data)).eq("id", data.id);
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

export const deleteProduct = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.from("products").delete().eq("id", data.id);
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

// --- Checkout ---------------------------------------------------------------

export const createCheckout = createServerFn({ method: "POST" })
  .validator(
    z.object({
      items: z
        .array(
          z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(99) }),
        )
        .min(1, "Your cart is empty."),
      fulfillment: z.enum(["delivery", "pickup"]),
      address: z.string().optional(),
      phone: z.string().optional(),
      notes: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    if (!stripeConfigured()) {
      return {
        ok: false as const,
        message: "The store isn't accepting payments yet — an admin needs to add a Stripe key.",
      };
    }

    // create_order prices every line from the products table server-side.
    const { data: order, error } = await supabase.rpc("create_order", {
      _items: data.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
      _fulfillment: data.fulfillment,
      _address: data.address ?? null,
      _phone: data.phone ?? null,
      _notes: data.notes ?? null,
    });
    if (error) return { ok: false as const, message: error.message };

    const created = order as unknown as OrderRow;

    const { data: items } = await supabase
      .from("order_items")
      .select("name_snapshot, unit_price_cents, quantity")
      .eq("order_id", created.id);

    const origin = new URL(getRequestUrl()).origin;

    try {
      const session = await createCheckoutSession({
        lineItems: (items ?? []).map((it) => ({
          name: it.name_snapshot as string,
          amount_cents: it.unit_price_cents as number,
          quantity: it.quantity as number,
          currency: created.currency,
        })),
        successUrl: `${origin}/app/orders?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/store?checkout=cancelled`,
        metadata: { order_id: created.id, order_ref: created.ref },
        customerEmail: user.email ?? undefined,
      });

      await supabase.rpc("attach_order_session", {
        _order_id: created.id,
        _session_id: session.id,
      });

      return { ok: true as const, url: session.url, orderRef: created.ref };
    } catch (e) {
      return { ok: false as const, message: e instanceof Error ? e.message : "Checkout failed." };
    }
  });

/**
 * Called when Stripe redirects back with a session id. We re-fetch the session
 * from Stripe (the source of truth) and, only if it is actually paid AND its
 * order belongs to this user, mark the order paid via the service-role client.
 * A customer cannot fake payment by calling this with a random id.
 */
export const confirmCheckout = createServerFn({ method: "POST" })
  .validator(z.object({ sessionId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { user } = await requireUser();

    if (!stripeConfigured()) return { ok: false as const, message: "Payments not configured." };

    let session;
    try {
      session = await getCheckoutSession(data.sessionId);
    } catch (e) {
      return {
        ok: false as const,
        message: e instanceof Error ? e.message : "Could not verify payment.",
      };
    }

    if (session.payment_status !== "paid") {
      return { ok: false as const, message: "Payment not completed." };
    }

    const orderId = session.metadata.order_id;
    if (!orderId) return { ok: false as const, message: "Order reference missing." };

    const admin = getSupabaseAdminClient();

    // Ownership check before granting anything.
    const { data: ord } = await admin
      .from("orders")
      .select("id, customer_id, ref")
      .eq("id", orderId)
      .maybeSingle();
    if (!ord || ord.customer_id !== user.id) {
      return { ok: false as const, message: "Order not found." };
    }

    const { error } = await admin.rpc("mark_order_paid", {
      _order_id: orderId,
      _payment_intent: session.payment_intent,
    });
    if (error) return { ok: false as const, message: error.message };

    return { ok: true as const, ref: ord.ref as string };
  });

// --- Orders -----------------------------------------------------------------

export const listMyOrders = createServerFn({ method: "GET" }).handler(
  async (): Promise<OrderRow[]> => {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase
      .from("order_overview")
      .select(ORDER_OVERVIEW_FIELDS)
      .eq("customer_id", user.id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as OrderRow[];
  },
);

export const getOrder = createServerFn({ method: "GET" })
  .validator(z.object({ orderId: z.string().uuid() }))
  .handler(async ({ data }): Promise<{ order: OrderRow | null; items: OrderItemRow[] }> => {
    const { supabase } = await requireUser();
    const [{ data: order }, { data: items }] = await Promise.all([
      supabase
        .from("order_overview")
        .select(ORDER_OVERVIEW_FIELDS)
        .eq("id", data.orderId)
        .maybeSingle(),
      supabase
        .from("order_items")
        .select("id, product_id, name_snapshot, unit_price_cents, quantity")
        .eq("order_id", data.orderId),
    ]);
    return {
      order: (order ?? null) as unknown as OrderRow | null,
      items: (items ?? []) as unknown as OrderItemRow[],
    };
  });

/** Customer cancels their own still-unpaid order (abandoned checkout). Restores stock. */
export const cancelMyOrder = createServerFn({ method: "POST" })
  .validator(z.object({ orderId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireUser();
    const { error } = await supabase.rpc("cancel_my_order", { _order_id: data.orderId });
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

export const listAllOrders = createServerFn({ method: "GET" }).handler(
  async (): Promise<OrderRow[]> => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from("order_overview")
      .select(ORDER_OVERVIEW_FIELDS)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as OrderRow[];
  },
);

export const setOrderStatus = createServerFn({ method: "POST" })
  .validator(
    z.object({
      orderId: z.string().uuid(),
      status: z.enum(["paid", "fulfilling", "ready", "completed", "cancelled", "refunded"]),
    }),
  )
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc("admin_set_order_status", {
      _order_id: data.orderId,
      _status: data.status,
    });
    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });
