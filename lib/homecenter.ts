import { formatCop } from "./format";
import { GAME_UA } from "./games";
import type { StoreConfig } from "./stores";
import { computeTax, detectProductType } from "./tax";
import type { Deal } from "./types";

/** Homecenter corre en la misma plataforma de Falabella, pero su __NEXT_DATA__ tiene otra forma. */
export interface HomecenterPrice {
  /** INTERNET = precio de la web; NORMAL = precio regular (tachado si hay INTERNET); CMR = con tarjeta. */
  type: string;
  label?: string;
  priceWithoutFormatting: number;
}

export interface HomecenterResult {
  productId: string;
  skuId?: string;
  displayName: string;
  brand?: string;
  /** Código de categoría propio: 0211… = cómputo y gamer, 0316… = televisores y video. */
  merchantCategoryId?: string;
  prices?: HomecenterPrice[];
  mediaUrls?: string[];
}

/** Homecenter vende sobre todo hogar: solo se dejan pasar cómputo y televisión. */
const TECH_CODES = ["0211", "0316"];

export function isHomecenterTech(code: string | undefined): boolean {
  return !!code && TECH_CODES.some((p) => code.startsWith(p));
}

export function homecenterResultToDeal(r: HomecenterResult, store: StoreConfig): Deal | null {
  if (!isHomecenterTech(r.merchantCategoryId)) return null;

  const prices = (r.prices ?? []).filter((p) => p.priceWithoutFormatting > 0);
  const normal = prices.find((p) => p.type === "NORMAL")?.priceWithoutFormatting ?? 0;
  const cmr = prices.find((p) => p.type === "CMR")?.priceWithoutFormatting;
  // El precio con tarjeta CMR exige la tarjeta: no es el precio principal.
  const open = prices.filter((p) => p.type !== "CMR").map((p) => p.priceWithoutFormatting);
  const current = open.length ? Math.min(...open) : cmr;
  if (!current) return null;

  const title = r.displayName.trim();
  // Sin ruta de categoría: "0211" mezcla portátiles con mouses, así que decide el nombre.
  const productType = detectProductType(title, [], "tecnologia");
  const price = computeTax({ amount: current, currency: "COP", fxToCop: 1, includesTax: true, productType });
  const referencePrice = normal > current ? normal : undefined;
  const savings = referencePrice ? referencePrice - price.total : 0;
  const discountPct = referencePrice ? Math.floor((savings / referencePrice) * 100) : 0;

  return {
    id: `${store.id}:${r.productId}`,
    title,
    brand: (r.brand ?? "").trim(),
    storeId: store.id,
    storeName: store.name,
    category: "tecnologia",
    productType,
    // La tienda redirige /product/<id>/ a la URL completa con el nombre.
    url: `https://${store.host}/homecenter-co/product/${r.productId}/`,
    image: r.mediaUrls?.[0],
    price,
    referencePrice,
    discountPct,
    savings,
    suspicious: discountPct > 80,
    badge: cmr && cmr < current ? `Con CMR ${formatCop(cmr)}` : undefined,
  };
}

/** Lee los resultados embebidos. Búsquedas como "celular" redirigen a una categoría sin listado: devuelve []. */
export function parseHomecenterPage(html: string): HomecenterResult[] {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Página sin datos");
  const data = JSON.parse(m[1]) as {
    props?: { pageProps?: { searchProps?: { searchData?: { results?: HomecenterResult[] } } } };
  };
  return data.props?.pageProps?.searchProps?.searchData?.results ?? [];
}

export async function fetchHomecenter(store: StoreConfig, query: string): Promise<HomecenterResult[]> {
  const res = await fetch(`https://${store.host}/homecenter-co/search?Ntt=${encodeURIComponent(query)}`, {
    headers: { accept: "text/html", "accept-language": "es-CO,es;q=0.9", "user-agent": GAME_UA },
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
    // Las búsquedas de categoría ("celular") redirigen a una página sin listado: no es un error.
    redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400) return [];
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseHomecenterPage(await res.text());
}
