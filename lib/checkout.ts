import { isPayableStore, MAX_QTY } from "./cart";
import { parseCommissionRate, summarize, type Quote, type QuoteLine } from "./pricing";
import { storeById } from "./stores";
import { fetchVariants, VariantsError, type ProductVariants } from "./variants";

/**
 * Antes de cobrar, el servidor vuelve a leer cada producto en su tienda: el precio, la talla y el stock que
 * manda el navegador no se creen. Se cobra con lo que diga la tienda en ese momento.
 */

export const MAX_CHECKOUT_LINES = 30;

export interface CheckoutInputItem {
  id: string;
  storeId: string;
  url: string;
  image?: string;
  variantId: string;
  qty: number;
}

export interface CheckoutProblem {
  /** Id del producto en el carrito, o "" si el problema es del carrito entero. */
  id: string;
  message: string;
}

const isStr = (v: unknown, max = 500): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

function httpsUrl(v: unknown): string | undefined {
  if (!isStr(v, 1000)) return undefined;
  try {
    return new URL(v).protocol === "https:" ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Lee los productos que manda el navegador. Lo que no se puede pagar en pilas. se reporta, no se cobra. */
export function parseCheckoutItems(raw: unknown): { items: CheckoutInputItem[]; problems: CheckoutProblem[] } {
  const problems: CheckoutProblem[] = [];
  if (!Array.isArray(raw) || raw.length === 0) return { items: [], problems: [{ id: "", message: "El carrito está vacío" }] };
  if (raw.length > MAX_CHECKOUT_LINES) {
    return { items: [], problems: [{ id: "", message: `Máximo ${MAX_CHECKOUT_LINES} productos por pedido` }] };
  }
  const items: CheckoutInputItem[] = [];
  const seen = new Set<string>();
  for (const x of raw as Record<string, unknown>[]) {
    const id = isStr(x?.id, 300) ? x.id : "";
    if (!id || !isStr(x.storeId, 40) || !isStr(x.url, 1000)) {
      problems.push({ id, message: "Producto no válido" });
      continue;
    }
    if (!isPayableStore(x.storeId)) {
      problems.push({ id, message: `${storeById(x.storeId)?.name ?? "Esta tienda"} se compra directo en la tienda` });
      continue;
    }
    const variantId = typeof x.variantId === "number" ? String(x.variantId) : x.variantId;
    if (!isStr(variantId, 40)) {
      problems.push({ id, message: "Elige la talla o la opción" });
      continue;
    }
    const qty = Number(x.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      problems.push({ id, message: `La cantidad va de 1 a ${MAX_QTY}` });
      continue;
    }
    const key = `${id}|${variantId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ id, storeId: x.storeId, url: x.url, image: httpsUrl(x.image), variantId, qty });
  }
  return { items, problems };
}

export type VariantsFetcher = (storeId: string, url: string) => Promise<ProductVariants>;

/** Precio en vivo de cada producto. Si algo cambió (agotado, ya no existe), queda en `problems`. */
export async function buildQuote(
  items: CheckoutInputItem[],
  commissionRate: number,
  fetcher: VariantsFetcher = fetchVariants,
): Promise<{ quote: Quote; problems: CheckoutProblem[] }> {
  const problems: CheckoutProblem[] = [];
  // Un producto con dos tallas en el carrito se consulta una sola vez.
  const byUrl = new Map<string, Promise<ProductVariants>>();
  const load = (x: CheckoutInputItem) => {
    const key = `${x.storeId}|${x.url}`;
    let p = byUrl.get(key);
    if (!p) {
      p = fetcher(x.storeId, x.url);
      p.catch(() => {});
      byUrl.set(key, p);
    }
    return p;
  };

  const results = await Promise.all(
    items.map(async (x): Promise<QuoteLine | null> => {
      let product: ProductVariants;
      try {
        product = await load(x);
      } catch (err) {
        const msg = err instanceof VariantsError && err.status === 404 ? err.message : "No pudimos leer el precio en la tienda";
        problems.push({ id: x.id, message: msg });
        return null;
      }
      const v = product.variants.find((v) => v.id === x.variantId);
      if (!v) {
        problems.push({ id: x.id, message: "Esa talla ya no existe, elige otra" });
        return null;
      }
      if (!v.available || v.price <= 0) {
        problems.push({ id: x.id, message: `Talla ${v.title} agotada` });
        return null;
      }
      return {
        id: x.id,
        storeId: x.storeId,
        storeName: storeById(x.storeId)?.name ?? x.storeId,
        title: product.title,
        url: x.url,
        image: x.image,
        variantId: v.id,
        // "Talla: 32", "Talla / color: 08 azul": así se entiende en el pedido y en el panel.
        variantTitle: v.title === "Única" ? v.title : `${product.option}: ${v.title}`,
        unitPrice: v.price,
        qty: x.qty,
      };
    }),
  );
  return { quote: summarize(results.filter((l): l is QuoteLine => !!l), commissionRate), problems };
}

export interface Shipping {
  fullName: string;
  legalId: string;
  phone: string;
  address: string;
  city: string;
  region: string;
  notes: string;
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Datos de envío. Devuelve los errores por campo para mostrarlos en el formulario. */
export function parseShipping(raw: unknown): { shipping?: Shipping; errors: Partial<Record<keyof Shipping, string>> } {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const s: Shipping = {
    fullName: clean(r.fullName, 80),
    legalId: clean(r.legalId, 15).replace(/[.\s-]/g, ""),
    phone: clean(r.phone, 20).replace(/[\s()-]/g, "").replace(/^\+?57/, ""),
    address: clean(r.address, 120),
    city: clean(r.city, 60),
    region: clean(r.region, 40),
    notes: clean(r.notes, 200),
  };
  const errors: Partial<Record<keyof Shipping, string>> = {};
  if (s.fullName.length < 3) errors.fullName = "Escribe tu nombre completo";
  if (!/^\d{5,12}$/.test(s.legalId)) errors.legalId = "Cédula: solo números";
  if (!/^3\d{9}$/.test(s.phone)) errors.phone = "Celular de 10 dígitos (3xx…)";
  if (s.address.length < 5) errors.address = "Escribe la dirección";
  if (s.city.length < 2) errors.city = "Escribe la ciudad";
  if (s.region.length < 2) errors.region = "Escribe el departamento";
  return Object.keys(errors).length ? { errors } : { shipping: s, errors };
}

/** Comisión de pilas. (`COMMISSION_RATE`, p. ej. 0.03 = 3 %). Solo en el servidor. */
export function commissionRate(): number {
  return parseCommissionRate(process.env.COMMISSION_RATE);
}
