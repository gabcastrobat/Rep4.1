import type { StoreConfig } from "./stores";
import { computeTax } from "./tax";
import type { Deal } from "./types";

export const GAME_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

export interface GameInput {
  store: StoreConfig;
  id: string;
  title: string;
  /** Plataformas, p. ej. "PC" o "PS4 · PS5". Se muestra donde va la marca. */
  platforms: string;
  url: string;
  image?: string;
  /** Precio actual en la moneda de la tienda. */
  final: number;
  /** Precio normal en la moneda de la tienda. */
  original: number;
  currency: string;
  fxToCop: number;
  badge?: string;
}

/** Pasa un juego a Deal con precio en COP e IVA de servicio digital. */
export function buildGameDeal(g: GameInput): Deal {
  const base = {
    currency: g.currency,
    fxToCop: g.fxToCop,
    includesTax: g.store.pricesIncludeTax,
    productType: "juego" as const,
  };
  const price = computeTax({ ...base, amount: g.final });
  const referencePrice = g.original > g.final ? computeTax({ ...base, amount: g.original }).total : undefined;
  const savings = referencePrice ? referencePrice - price.total : 0;
  const discountPct = referencePrice ? Math.round((savings / referencePrice) * 100) : 0;

  return {
    id: `${g.store.id}:${g.id}`,
    title: g.title,
    brand: g.platforms,
    storeId: g.store.id,
    storeName: g.store.name,
    category: "juegos",
    productType: "juego",
    url: g.url,
    image: g.image,
    price,
    referencePrice,
    discountPct,
    savings,
    // Los descuentos de las tiendas de juegos son sobre su propio precio de lista: no son sospechosos.
    suspicious: false,
    badge: g.badge,
  };
}

export function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&reg;/g, "®")
    .replace(/&trade;/g, "™")
    .trim();
}

export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short" })
    .format(new Date(iso))
    .replace(" de ", " ")
    .replace(".", "");
}
