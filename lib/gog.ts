import { buildGameDeal, GAME_UA } from "./games";
import type { StoreConfig } from "./stores";
import type { Deal } from "./types";

/** Producto del catálogo público de GOG (catalog.gog.com). */
export interface GogProduct {
  id: string;
  slug: string;
  title: string;
  coverHorizontal?: string;
  operatingSystems?: string[];
  storeLink?: string;
  price?: {
    finalMoney?: { amount: string; currency: string };
    baseMoney?: { amount: string; currency: string };
  } | null;
}

const OS: Record<string, string> = { windows: "Windows", osx: "Mac", linux: "Linux" };

/** GOG cobra en Colombia en dólares con precio regional (más bajo que en EE. UU.). */
export function gogProductToDeal(p: GogProduct, store: StoreConfig, usdCop: number): Deal | null {
  const final = Number(p.price?.finalMoney?.amount);
  const base = Number(p.price?.baseMoney?.amount);
  if (!Number.isFinite(final) || !Number.isFinite(base)) return null;
  const currency = p.price?.finalMoney?.currency ?? "USD";

  return buildGameDeal({
    store,
    id: p.id,
    title: p.title.trim(),
    platforms: (p.operatingSystems ?? []).map((o) => OS[o] ?? o).join(" · ") || "PC",
    url: (p.storeLink ?? `https://www.gog.com/en/game/${p.slug}`).replace("/en/", "/es/"),
    image: p.coverHorizontal,
    final,
    original: Math.max(base, final),
    currency,
    fxToCop: currency === "COP" ? 1 : usdCop,
    // Solo es noticia si normalmente cuesta: GWENT y similares son gratis siempre.
    badge: final === 0 && base > 0 ? "Gratis" : undefined,
  });
}

export interface GogOptions {
  term?: string;
  /** Solo juegos en oferta, ordenados por tendencia. */
  discounted?: boolean;
  count?: number;
}

export async function fetchGog(opts: GogOptions): Promise<GogProduct[]> {
  const params: [string, string][] = [
    ["limit", String(Math.min(opts.count ?? 30, 100))],
    ["order", "desc:trending"],
    ["productType", "in:game,pack"],
    ["page", "1"],
    // Precio regional de Colombia.
    ["countryCode", "CO"],
    ["locale", "es-ES"],
    ["currencyCode", "USD"],
  ];
  if (opts.term) params.push(["query", `like:${opts.term}`]);
  if (opts.discounted) params.push(["discounted", "eq:true"]);
  const url = `https://catalog.gog.com/v1/catalog?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;

  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": GAME_UA },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { products?: GogProduct[] };
  if (!Array.isArray(data.products)) throw new Error("Respuesta inesperada");
  return data.products;
}
