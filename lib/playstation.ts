import { buildGameDeal, GAME_UA } from "./games";
import type { StoreConfig } from "./stores";
import type { Deal } from "./types";

/** Categoría "Todas las ofertas" de PlayStation Store. */
const DEALS_CATEGORY = "3f772501-f6f8-49b7-abac-874a88ca4897";
/** Hash de la consulta persistida `categoryGridRetrieve` que usa la web de la tienda. */
const GRID_QUERY_HASH = "4ce7d410a4db2c8b635a48c1dcec375906ff63b19dadd87e073f8fd0c0481d35";

export interface PsProduct {
  id: string;
  name: string;
  platforms?: string[];
  storeDisplayClassification?: string;
  media?: { role: string; type: string; url: string }[];
  price?: {
    basePrice?: string | null;
    discountedPrice?: string | null;
    isFree?: boolean;
    isExclusive?: boolean;
    isTiedToSubscription?: boolean;
  } | null;
}

/** "US$49.99" → { currency: "USD", amount: 49.99 }; "Gratis" → 0. */
export function parsePsPrice(text: string | null | undefined): { currency: "USD" | "COP"; amount: number } | null {
  if (!text) return null;
  if (/gratis|free/i.test(text)) return { currency: "USD", amount: 0 };
  if (/US\$/.test(text)) {
    const n = Number(text.replace(/[^\d.]/g, ""));
    return Number.isFinite(n) ? { currency: "USD", amount: n } : null;
  }
  // Por si la tienda pasa a pesos: "$ 199.900"
  const n = Number(text.replace(/[^\d,]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? { currency: "COP", amount: n } : null;
}

const IMAGE_ROLES = ["GAMEHUB_COVER_ART", "SIXTEEN_BY_NINE_BANNER", "BACKGROUND", "MASTER"];

function pickImage(media: PsProduct["media"]): string | undefined {
  const images = (media ?? []).filter((m) => m.type === "IMAGE");
  for (const role of IMAGE_ROLES) {
    const m = images.find((i) => i.role === role);
    if (m) return `${m.url}?w=480&thumb=false`;
  }
  return images[0]?.url;
}

export function psProductToDeal(p: PsProduct, store: StoreConfig, usdCop: number): Deal | null {
  const price = p.price;
  // Descuentos solo para suscriptores de PS Plus: no son para todos, se omiten.
  if (!price || price.isExclusive || price.isTiedToSubscription) return null;
  const final = parsePsPrice(price.discountedPrice);
  const original = parsePsPrice(price.basePrice) ?? final;
  if (!final || !original) return null;

  return buildGameDeal({
    store,
    id: p.id,
    title: p.name.trim(),
    platforms: (p.platforms ?? []).join(" · ") || "PlayStation",
    url: `https://store.playstation.com/es-co/product/${p.id}`,
    image: pickImage(p.media),
    final: final.amount,
    original: Math.max(original.amount, final.amount),
    currency: final.currency,
    fxToCop: usdCop,
  });
}

async function fetchPage(offset: number, size: number): Promise<{ products: PsProduct[]; isLast: boolean }> {
  const variables = {
    id: DEALS_CATEGORY,
    pageArgs: { size, offset },
    sortBy: { name: "sales30", isAscending: false },
    filterBy: ["storeDisplayClassification:FULL_GAME"],
    facetOptions: [],
  };
  const extensions = { persistedQuery: { version: 1, sha256Hash: GRID_QUERY_HASH } };
  const url =
    "https://web.np.playstation.com/api/graphql/v1/op?operationName=categoryGridRetrieve" +
    `&variables=${encodeURIComponent(JSON.stringify(variables))}` +
    `&extensions=${encodeURIComponent(JSON.stringify(extensions))}`;

  const res = await fetch(url, {
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "user-agent": GAME_UA,
      "x-psn-store-locale-override": "es-CO",
    },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    data?: { categoryGridRetrieve?: { products?: PsProduct[]; pageInfo?: { isLast?: boolean } } };
    errors?: { message: string }[];
  };
  const grid = data.data?.categoryGridRetrieve;
  if (!grid?.products) throw new Error(data.errors?.[0]?.message ?? "Respuesta inesperada");
  return { products: grid.products, isLast: grid.pageInfo?.isLast ?? true };
}

/** Las ofertas más vendidas del mes (juegos completos), hasta `max`. */
export async function fetchPlayStationDeals(max = 300): Promise<PsProduct[]> {
  const size = 100;
  const pages = Math.ceil(max / size);
  const results = await Promise.all(Array.from({ length: pages }, (_, i) => fetchPage(i * size, size)));
  return results.flatMap((r) => r.products).slice(0, max);
}
