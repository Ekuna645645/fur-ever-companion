/**
 * Minimal Stripe client over the REST API — no SDK dependency, so it bundles
 * cleanly on the nitro/Vercel runtime. We only need Checkout Sessions.
 *
 * STRIPE_SECRET_KEY is a plain server env var (NOT VITE_*). Use test keys
 * (sk_test_…) for development — the whole flow works end to end with Stripe's
 * test cards and no real money. When the key is absent, stripeConfigured() is
 * false and callers surface a friendly "payments not set up yet" message.
 */
const STRIPE_API = "https://api.stripe.com/v1";

function secretKey(): string | null {
  return process.env.STRIPE_SECRET_KEY || null;
}

export function stripeConfigured(): boolean {
  return !!secretKey();
}

/** Flatten nested objects/arrays into Stripe's bracketed form-encoding. */
function encode(params: Record<string, unknown>, prefix = ""): [string, string][] {
  const out: [string, string][] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value == null) continue;
    const k = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((v, i) => {
        if (typeof v === "object" && v !== null) {
          out.push(...encode(v as Record<string, unknown>, `${k}[${i}]`));
        } else {
          out.push([`${k}[${i}]`, String(v)]);
        }
      });
    } else if (typeof value === "object") {
      out.push(...encode(value as Record<string, unknown>, k));
    } else {
      out.push([k, String(value)]);
    }
  }
  return out;
}

async function stripeRequest(path: string, method: "GET" | "POST", body?: Record<string, unknown>) {
  const key = secretKey();
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");

  const init: RequestInit = {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
  };
  if (body) {
    init.body = new URLSearchParams(encode(body)).toString();
  }

  const res = await fetch(`${STRIPE_API}${path}`, init);
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? `Stripe error (${res.status})`);
  }
  return json;
}

export type CheckoutLineItem = {
  name: string;
  amount_cents: number;
  quantity: number;
  currency: string;
};

export async function createCheckoutSession(opts: {
  lineItems: CheckoutLineItem[];
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  customerEmail?: string;
}): Promise<{ id: string; url: string }> {
  const session = await stripeRequest("/checkout/sessions", "POST", {
    mode: "payment",
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    customer_email: opts.customerEmail,
    metadata: opts.metadata,
    line_items: opts.lineItems.map((li) => ({
      quantity: li.quantity,
      price_data: {
        currency: li.currency,
        unit_amount: li.amount_cents,
        product_data: { name: li.name },
      },
    })),
  });
  return { id: session.id as string, url: session.url as string };
}

export async function getCheckoutSession(id: string): Promise<{
  payment_status: string;
  payment_intent: string | null;
  metadata: Record<string, string>;
}> {
  const s = await stripeRequest(`/checkout/sessions/${encodeURIComponent(id)}`, "GET");
  return {
    payment_status: s.payment_status as string,
    payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : null,
    metadata: (s.metadata ?? {}) as Record<string, string>,
  };
}
