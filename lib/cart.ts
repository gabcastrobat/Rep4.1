import { storeById } from "./stores";
import type { Deal } from "./types";

/**
 * Carrito multi-tienda. pilas. no vende nada: el carrito junta ofertas de varias tiendas y, al pagar,
 * entrega cada grupo a su tienda.
 *
 * - Tiendas Shopify: se arma un "cart permalink" (`https://tienda/cart/VARIANTE:CANTIDAD,…`), que abre el
 *   checkout de la tienda con los productos y la talla elegida ya cargados. Sale por `/api/go`, así que los
 *   programas de afiliados de `AFFILIATES` (p. ej. `{"gef":{"params":{"discount":"TU-CODIGO"}}}`) se aplican
 *   al checkout.
 * - Las demás tiendas: el carrito lleva a la página de cada producto.
 *
 * Este módulo también se usa en el navegador: no lee variables de entorno.
 */

export interface CartVariant {
  id: number;
  title: string;
  available: boolean;
  /** Precio en COP con impuestos (las tiendas Shopify del buscador publican en COP con IVA). */
  price: number;
}

export interface CartItem {
  /** Id del Deal: `tienda:producto`. */
  id: string;
  storeId: string;
  storeName: string;
  title: string;
  brand: string;
  image?: string;
  url: string;
  /** Precio mostrado en la tarjeta (variante más barata), en COP con impuestos. */
  price: number;
  referencePrice?: number;
  qty: number;
  /** Solo Shopify: handle del producto, para pedir sus variantes. */
  handle?: string;
  /** Solo Shopify: variante (talla/color) elegida. */
  variantId?: number;
  variantTitle?: string;
  addedAt: number;
}

export const MAX_QTY = 10;
export const CART_STORAGE_KEY = "pilas-carrito-v1";

/** `handle` de una URL de producto Shopify (`https://tienda/products/<handle>`). */
export function shopifyHandle(url: string): string | undefined {
  try {
    const m = new URL(url).pathname.match(/^\/products\/([a-z0-9][a-z0-9_-]*)\/?$/i);
    return m?.[1];
  } catch {
    return undefined;
  }
}

export function isShopifyStore(storeId: string): boolean {
  return storeById(storeId)?.kind === "shopify";
}

export function itemFromDeal(deal: Deal, now = Date.now()): CartItem {
  return {
    id: deal.id,
    storeId: deal.storeId,
    storeName: deal.storeName,
    title: deal.title,
    brand: deal.brand,
    image: deal.image,
    url: deal.url,
    price: deal.price.total,
    referencePrice: deal.referencePrice,
    qty: 1,
    handle: isShopifyStore(deal.storeId) ? shopifyHandle(deal.url) : undefined,
    addedAt: now,
  };
}

const clampQty = (n: number) => Math.min(MAX_QTY, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)));

/** Agrega un producto; si ya estaba, suma una unidad. */
export function addItem(items: CartItem[], item: CartItem): CartItem[] {
  const i = items.findIndex((x) => x.id === item.id);
  if (i < 0) return [...items, { ...item, qty: clampQty(item.qty) }];
  return items.map((x, j) => (j === i ? { ...x, qty: clampQty(x.qty + item.qty) } : x));
}

export function setQty(items: CartItem[], id: string, qty: number): CartItem[] {
  return items.map((x) => (x.id === id ? { ...x, qty: clampQty(qty) } : x));
}

export function removeItem(items: CartItem[], id: string): CartItem[] {
  return items.filter((x) => x.id !== id);
}

export function setVariant(items: CartItem[], id: string, v: CartVariant): CartItem[] {
  return items.map((x) => (x.id === id ? { ...x, variantId: v.id, variantTitle: v.title, price: v.price } : x));
}

export function itemCount(items: CartItem[]): number {
  return items.reduce((n, x) => n + x.qty, 0);
}

export function lineTotal(x: CartItem): number {
  return x.price * x.qty;
}

/** Ahorro frente al precio "antes" de la tienda, solo cuando lo hay. */
export function lineSavings(x: CartItem): number {
  return x.referencePrice && x.referencePrice > x.price ? (x.referencePrice - x.price) * x.qty : 0;
}

export interface StoreGroup {
  storeId: string;
  storeName: string;
  shopify: boolean;
  items: CartItem[];
  total: number;
  savings: number;
  /** Shopify: el permalink al checkout, o `null` si falta elegir talla en algún producto. */
  checkoutUrl: string | null;
}

/**
 * Cart permalink de Shopify: abre el checkout de la tienda con esas variantes y cantidades.
 * Devuelve `null` si algún producto no tiene variante elegida.
 */
export function shopifyCartUrl(host: string, items: Pick<CartItem, "variantId" | "qty">[]): string | null {
  if (!items.length || items.some((x) => !x.variantId)) return null;
  return `https://${host}/cart/${items.map((x) => `${x.variantId}:${clampQty(x.qty)}`).join(",")}`;
}

/** Agrupa por tienda, en el orden en que se agregaron. */
export function groupByStore(items: CartItem[]): StoreGroup[] {
  const groups = new Map<string, StoreGroup>();
  for (const x of items) {
    const store = storeById(x.storeId);
    const g = groups.get(x.storeId) ?? {
      storeId: x.storeId,
      storeName: x.storeName,
      shopify: store?.kind === "shopify",
      items: [],
      total: 0,
      savings: 0,
      checkoutUrl: null,
    };
    g.items.push(x);
    g.total += lineTotal(x);
    g.savings += lineSavings(x);
    groups.set(x.storeId, g);
  }
  for (const g of groups.values()) {
    const host = storeById(g.storeId)?.host;
    if (g.shopify && host) g.checkoutUrl = shopifyCartUrl(host, g.items);
  }
  return [...groups.values()];
}

/** Lee el carrito guardado. Descarta lo que no tenga forma de producto (versiones viejas, datos editados). */
export function parseCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data
    .filter(
      (x): x is CartItem =>
        typeof x === "object" &&
        x !== null &&
        typeof x.id === "string" &&
        typeof x.storeId === "string" &&
        !!storeById(x.storeId) &&
        typeof x.title === "string" &&
        typeof x.url === "string" &&
        typeof x.price === "number" &&
        x.price >= 0,
    )
    .map((x) => ({ ...x, qty: clampQty(x.qty) }));
}
