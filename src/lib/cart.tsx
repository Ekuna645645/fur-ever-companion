import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type CartItem = {
  productId: string;
  name: string;
  priceCents: number;
  currency: string;
  imageUrl: string | null;
  quantity: number;
  stock: number;
};

type CartCtx = {
  items: CartItem[];
  count: number;
  subtotalCents: number;
  add: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const Ctx = createContext<CartCtx | null>(null);
const STORAGE_KEY = "mf_cart_v1";
// Must match the server's per-line cap in createCheckout (z.number().max(99)).
const MAX_LINE_QTY = 99;

const clampQty = (qty: number, stock: number) =>
  Math.max(1, Math.min(qty, MAX_LINE_QTY, stock > 0 ? stock : MAX_LINE_QTY));

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  // Hydrate from localStorage after mount (avoids SSR/client mismatch).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {
      /* ignore malformed cart */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* storage full / unavailable */
    }
  }, [items]);

  const add = useCallback((item: Omit<CartItem, "quantity">, qty = 1) => {
    setItems((cur) => {
      const found = cur.find((i) => i.productId === item.productId);
      if (found) {
        return cur.map((i) =>
          i.productId === item.productId
            ? { ...i, ...item, quantity: clampQty(i.quantity + qty, item.stock) }
            : i,
        );
      }
      return [...cur, { ...item, quantity: clampQty(qty, item.stock) }];
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setItems((cur) =>
      qty <= 0
        ? cur.filter((i) => i.productId !== productId)
        : cur.map((i) =>
            i.productId === productId ? { ...i, quantity: clampQty(qty, i.stock) } : i,
          ),
    );
  }, []);

  const remove = useCallback(
    (productId: string) => setItems((cur) => cur.filter((i) => i.productId !== productId)),
    [],
  );

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartCtx>(() => {
    const count = items.reduce((n, i) => n + i.quantity, 0);
    const subtotalCents = items.reduce((n, i) => n + i.priceCents * i.quantity, 0);
    return { items, count, subtotalCents, add, setQty, remove, clear };
  }, [items, add, setQty, remove, clear]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
