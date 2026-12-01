import { formatCop } from "./format";
import { GAME_UA } from "./games";
import type { StoreConfig } from "./stores";
import { detectGender } from "./gender";
import { computeTax, detectProductType } from "./tax";
import type { Category, Deal } from "./types";

export interface FalabellaPrice {
  type: string; // cmrPrice | eventPrice | internetPrice | normalPrice
  price: string[];
  crossed: boolean;
}

export interface FalabellaResult {
  productId: string;
  displayName: string;
  url: string;
  brand?: string;
  mediaUrls?: string[];
  prices?: FalabellaPrice[];
  GSCCategoryId?: string;
}

/** "2.299.900" → 2299900 */
export function parseCopText(text: string | undefined): number {
  const n = Number((text ?? "").replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Falabella clasifica cada producto con un código tipo Google Shopping:
 * G19… = tecnología, G08… = vestuario y calzado. Lo demás (hogar, belleza…) se descarta.
 */
export function categoryFromGsc(code: string | undefined): Category | null {
  if (!code) return null;
  if (code.startsWith("G19")) return "tecnologia";
  if (code.startsWith("G08")) return "ropa";
  return null;
}

/** Ruta de categoría sintética para que la regla de IVA reconozca portátiles y celulares. */
function gscPath(code: string): string {
  if (code.startsWith("G190203")) return "/Tecnología/Computadores/Portátiles/";
  if (code.startsWith("G190704")) return "/Tecnología/Celulares/";
  return "/Tecnología/";
}

export function falabellaResultToDeal(r: FalabellaResult, store: StoreConfig): Deal | null {
  const category = categoryFromGsc(r.GSCCategoryId);
  if (!category) return null;

  const prices = (r.prices ?? []).map((p) => ({ ...p, value: parseCopText(p.price?.[0]) })).filter((p) => p.value > 0);
  const crossed = prices.filter((p) => p.crossed).map((p) => p.value);
  // El precio con tarjeta CMR exige la tarjeta de Falabella: se muestra aparte, no como precio principal.
  const open = prices.filter((p) => !p.crossed && p.type !== "cmrPrice").map((p) => p.value);
  const cmr = prices.find((p) => p.type === "cmrPrice" && !p.crossed)?.value;

  const current = open.length ? Math.min(...open) : crossed.length ? Math.max(...crossed) : cmr;
  if (!current) return null;
  const ref = crossed.length ? Math.max(...crossed) : 0;

  const productType = detectProductType(r.displayName, [gscPath(r.GSCCategoryId!)], category);
  const price = computeTax({ amount: current, currency: "COP", fxToCop: 1, includesTax: true, productType });
  const referencePrice = ref > current ? ref : undefined;
  const savings = referencePrice ? referencePrice - price.total : 0;
  const discountPct = referencePrice ? Math.floor((savings / referencePrice) * 100) : 0;

  return {
    id: `${store.id}:${r.productId}`,
    title: r.displayName.trim(),
    brand: (r.brand ?? "").trim(),
    storeId: store.id,
    storeName: store.name,
    category,
    productType,
    url: r.url,
    image: r.mediaUrls?.[0],
    price,
    referencePrice,
    discountPct,
    savings,
    suspicious: discountPct > 80,
    gender: category === "ropa" ? detectGender(r.displayName) : undefined,
    badge: cmr && cmr < current ? `Con CMR ${formatCop(cmr)}` : undefined,
  };
}

/** Lee los resultados que la página de búsqueda de Falabella trae en __NEXT_DATA__. */
export function parseFalabellaPage(html: string): FalabellaResult[] {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Página sin datos");
  const data = JSON.parse(m[1]) as { props?: { pageProps?: { results?: FalabellaResult[] } } };
  // Algunas búsquedas llevan a páginas especiales sin listado: no es un error, solo no hay resultados.
  return data.props?.pageProps?.results ?? [];
}

export async function fetchFalabella(query: string): Promise<FalabellaResult[]> {
  const res = await fetch(`https://www.falabella.com.co/falabella-co/search?Ntt=${encodeURIComponent(query)}`, {
    headers: { accept: "text/html", "accept-language": "es-CO,es;q=0.9", "user-agent": GAME_UA },
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFalabellaPage(await res.text());
}
