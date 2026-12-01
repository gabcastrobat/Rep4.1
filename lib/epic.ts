import { buildGameDeal, GAME_UA, shortDate } from "./games";
import type { StoreConfig } from "./stores";
import type { Deal } from "./types";

interface EpicOffer {
  startDate: string;
  endDate: string;
}

export interface EpicElement {
  id: string;
  title: string;
  productSlug?: string | null;
  urlSlug?: string | null;
  offerMappings?: { pageSlug: string; pageType: string }[] | null;
  catalogNs?: { mappings?: { pageSlug: string; pageType: string }[] | null } | null;
  keyImages?: { type: string; url: string }[];
  price?: {
    totalPrice?: {
      discountPrice: number;
      originalPrice: number;
      currencyCode: string;
      currencyInfo?: { decimals?: number };
    };
  };
  promotions?: {
    promotionalOffers?: { promotionalOffers?: EpicOffer[] }[];
  } | null;
}

function slugOf(e: EpicElement): string | undefined {
  const mapping =
    e.offerMappings?.find((m) => m.pageType === "productHome") ??
    e.catalogNs?.mappings?.find((m) => m.pageType === "productHome") ??
    e.offerMappings?.[0];
  return mapping?.pageSlug ?? e.productSlug?.replace(/\/home$/, "") ?? undefined;
}

function imageOf(e: EpicElement): string | undefined {
  for (const type of ["OfferImageWide", "DieselStoreFrontWide", "Thumbnail", "OfferImageTall"]) {
    const img = e.keyImages?.find((k) => k.type === type);
    if (img) return img.url;
  }
  return undefined;
}

function activeOffer(e: EpicElement, now: number): EpicOffer | undefined {
  return e.promotions?.promotionalOffers
    ?.flatMap((p) => p.promotionalOffers ?? [])
    .find((o) => new Date(o.startDate).getTime() <= now && now < new Date(o.endDate).getTime());
}

/** Convierte una promoción de Epic en Deal: juegos gratis de la semana y descuentos vigentes. */
export function epicElementToDeal(e: EpicElement, store: StoreConfig, now = Date.now()): Deal | null {
  const total = e.price?.totalPrice;
  if (!total || total.originalPrice <= 0) return null; // free-to-play o "juego misterioso"
  if (total.discountPrice >= total.originalPrice) return null; // sin descuento

  const factor = 10 ** (total.currencyInfo?.decimals ?? 2);
  const offer = activeOffer(e, now);
  const free = total.discountPrice === 0;
  const badge = offer ? `${free ? "Gratis" : "Oferta"} hasta ${shortDate(offer.endDate)}` : free ? "Gratis" : undefined;
  const slug = slugOf(e);

  return buildGameDeal({
    store,
    id: e.id,
    title: e.title.trim(),
    platforms: "PC",
    url: slug ? `https://store.epicgames.com/es-ES/p/${slug}` : "https://store.epicgames.com/es-ES/free-games",
    image: imageOf(e),
    final: total.discountPrice / factor,
    original: total.originalPrice / factor,
    currency: total.currencyCode,
    fxToCop: 1,
    badge,
  });
}

/**
 * Epic no expone su catálogo completo sin autenticación (Cloudflare lo bloquea); este endpoint público
 * trae los juegos gratis de la semana y las promociones destacadas, con precios para Colombia.
 */
export async function fetchEpicPromotions(): Promise<EpicElement[]> {
  const res = await fetch(
    "https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=es-ES&country=CO&allowCountries=CO",
    { headers: { accept: "application/json", "user-agent": GAME_UA }, signal: AbortSignal.timeout(9000), cache: "no-store" },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { data?: { Catalog?: { searchStore?: { elements?: EpicElement[] } } } };
  const elements = data.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(elements)) throw new Error("Respuesta inesperada");
  return elements;
}
