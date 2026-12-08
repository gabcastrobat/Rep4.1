"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  CART_STORAGE_KEY,
  addItem,
  itemCount,
  itemFromDeal,
  parseCart,
  removeItem,
  setQty as setQtyIn,
  setVariant as setVariantIn,
  type CartItem,
  type CartVariant,
} from "@/lib/cart";
import type { Deal } from "@/lib/types";
import { CartDrawer } from "./CartDrawer";

interface CartApi {
  items: CartItem[];
  count: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  add: (deal: Deal) => void;
  has: (id: string) => boolean;
  remove: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  setVariant: (id: string, v: CartVariant) => void;
  clear: () => void;
}

const CartContext = createContext<CartApi | null>(null);

/** Carrito guardado en el navegador (localStorage): no hay cuentas ni datos personales en el servidor. */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setItems(parseCart(localStorage.getItem(CART_STORAGE_KEY)));
    setLoaded(true);
    // Mantiene el carrito igual en todas las pestañas abiertas.
    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_STORAGE_KEY) setItems(parseCart(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Modo privado o almacenamiento lleno: el carrito vive solo en esta pestaña.
    }
  }, [items, loaded]);

  const add = useCallback((deal: Deal) => {
    setItems((prev) => addItem(prev, itemFromDeal(deal)));
    setOpen(true);
  }, []);

  const api = useMemo<CartApi>(
    () => ({
      items,
      count: itemCount(items),
      open,
      setOpen,
      add,
      has: (id) => items.some((x) => x.id === id),
      remove: (id) => setItems((prev) => removeItem(prev, id)),
      setQty: (id, qty) => setItems((prev) => setQtyIn(prev, id, qty)),
      setVariant: (id, v) => setItems((prev) => setVariantIn(prev, id, v)),
      clear: () => setItems([]),
    }),
    [items, open, add],
  );

  return (
    <CartContext.Provider value={api}>
      {children}
      <CartDrawer />
    </CartContext.Provider>
  );
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart necesita <CartProvider>");
  return ctx;
}

/** Botón del encabezado con el número de productos. */
export function CartButton() {
  const { count, setOpen } = useCart();
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={`Abrir carrito${count ? `, ${count} productos` : ""}`}
      className="relative grid size-10 place-items-center rounded-full border border-line bg-surface transition hover:border-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" />
        <circle cx="10" cy="20.5" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="17" cy="20.5" r="1.3" fill="currentColor" stroke="none" />
      </svg>
      {count ? (
        <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-hot px-1 text-[11px] font-bold text-white tabular">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </button>
  );
}
