import { computeTax } from "./tax";
import type { PriceBreakdown } from "./types";

export type SubCategory = "video" | "musica" | "juegos" | "productividad" | "ia";

export interface SubOffer {
  label: string;
  /** Precio durante la oferta (0 = gratis). */
  priceCop?: number;
  /** Último día de la oferta, AAAA-MM-DD (hora Colombia). Sin fecha = vigente hasta nuevo aviso. */
  until?: string;
}

export interface SubPlan {
  name: string;
  /** Precio mensual final en COP (IVA incluido). null = no se pudo verificar: se enlaza a la tienda. */
  priceCop: number | null;
  /**
   * Servicios que en Colombia cobran en dólares (Claude, ChatGPT Plus, Perplexity): precio mensual en USD
   * sin impuestos. `withUsdPrices` llena `priceCop` con la TRM del día + IVA del 19 %.
   */
  priceUsd?: number;
  /** TRM usada para `priceCop` cuando el plan cobra en dólares. */
  usdCop?: number;
  /** Personas con cuenta propia que incluye el plan según el servicio (1 = individual). */
  members: number;
  detail?: string;
  offer?: SubOffer;
}

export interface SubService {
  id: string;
  name: string;
  category: SubCategory;
  color: string;
  /** Página oficial para suscribirse. */
  url: string;
  plans: SubPlan[];
  /** Regla del servicio para compartir. */
  sharing: string;
  source: { url: string; checkedAt: string; official: boolean };
  /** Lank (Chile, México, Perú; no confirmado en Colombia): enlace externo, sin precios. */
  lankUrl?: string;
}

export const SUB_CATEGORIES: { id: SubCategory; label: string }[] = [
  { id: "video", label: "Video" },
  { id: "musica", label: "Música" },
  { id: "juegos", label: "Juegos" },
  { id: "productividad", label: "Productividad" },
  { id: "ia", label: "IA" },
];

const CHECKED = "2026-12-01";

/**
 * Precios mensuales en Colombia. Ningún servicio publica una API de precios, así que se mantienen a mano
 * con su fuente y fecha de verificación. Los de fuente no oficial se marcan en la UI.
 */
export const SUBSCRIPTIONS: SubService[] = [
  {
    id: "netflix",
    name: "Netflix",
    category: "video",
    color: "#E50914",
    url: "https://www.netflix.com/co/",
    plans: [
      { name: "Básico", priceCop: 18_900, members: 1, detail: "1 pantalla a la vez" },
      { name: "Estándar", priceCop: 32_900, members: 1, detail: "2 pantallas a la vez, Full HD" },
      { name: "Premium", priceCop: 50_900, members: 1, detail: "4 pantallas a la vez, 4K" },
      { name: "Miembro extra", priceCop: 9_900, members: 1, detail: "Se agrega a Estándar o Premium para alguien fuera del hogar" },
    ],
    sharing: "La cuenta es para un solo hogar. Para alguien que vive en otra casa, Netflix vende “miembro extra”.",
    source: { url: "https://www.netflixindex.com/country/colombia", checkedAt: CHECKED, official: false },
    lankUrl: "https://somoslank.com/ver-grupos?plat=Netflix",
  },
  {
    id: "disney",
    name: "Disney+",
    category: "video",
    color: "#113CCF",
    url: "https://www.disneyplus.com/es-co",
    plans: [
      { name: "Estándar con anuncios", priceCop: 25_900, members: 1 },
      { name: "Estándar", priceCop: 36_900, members: 1 },
      { name: "Premium", priceCop: 54_900, members: 1 },
    ],
    sharing: "Perfiles para el mismo hogar.",
    source: { url: "https://www.disneyplus.com/es-co", checkedAt: CHECKED, official: true },
  },
  {
    id: "max",
    name: "HBO Max",
    category: "video",
    color: "#002BE7",
    url: "https://www.hbomax.com/co/es",
    plans: [
      { name: "Básico con anuncios", priceCop: 22_900, members: 1, offer: { label: "Black Friday: 50 % por 12 meses", priceCop: 11_450, until: "2026-11-30" } },
      { name: "Estándar", priceCop: 29_900, members: 1, offer: { label: "Black Friday: 50 % por 12 meses", priceCop: 14_950, until: "2026-11-30" } },
      { name: "Platino", priceCop: 40_900, members: 1, offer: { label: "Black Friday: 50 % por 12 meses", priceCop: 20_450, until: "2026-11-30" } },
    ],
    sharing: "Perfiles para el mismo hogar.",
    source: { url: "https://www.hbomax.com/co/es", checkedAt: CHECKED, official: true },
  },
  {
    id: "appletv",
    name: "Apple TV",
    category: "video",
    color: "#1D1D1F",
    url: "https://www.apple.com/co/apple-tv-plus/",
    plans: [
      { name: "Mensual", priceCop: 29_900, members: 6, detail: "Con Compartir en Familia, hasta 6 personas", offer: { label: "7 días gratis (nuevas suscripciones)", priceCop: 0 } },
    ],
    sharing: "Compartir en Familia de Apple: hasta 6 personas, cada una con su cuenta.",
    source: { url: "https://www.apple.com/co/apple-tv-plus/", checkedAt: CHECKED, official: true },
  },
  {
    id: "spotify",
    name: "Spotify",
    category: "musica",
    color: "#1DB954",
    url: "https://www.spotify.com/co/premium/",
    plans: [
      { name: "Premium Individual", priceCop: 18_500, members: 1, offer: { label: "3 meses por $0 si nunca probaste Premium", priceCop: 0, until: "2026-12-31" } },
      { name: "Premium Duo", priceCop: 24_500, members: 2, detail: "2 cuentas" },
      { name: "Premium Familiar", priceCop: 30_500, members: 6, detail: "Hasta 6 cuentas, controles parentales" },
      { name: "Premium Estudiantes", priceCop: 10_100, members: 1, detail: "Estudiantes verificados", offer: { label: "1 mes por $0", priceCop: 0 } },
    ],
    sharing: "Duo y Familiar son para personas que viven en el mismo domicilio.",
    source: { url: "https://www.spotify.com/co/premium/", checkedAt: CHECKED, official: true },
    lankUrl: "https://somoslank.com/",
  },
  {
    id: "applemusic",
    name: "Apple Music",
    category: "musica",
    color: "#FA2D48",
    url: "https://www.apple.com/co/apple-music/",
    plans: [
      { name: "Individual", priceCop: 18_500, members: 1, offer: { label: "Primer mes gratis", priceCop: 0 } },
      { name: "Familiar", priceCop: 30_500, members: 6, detail: "Hasta 6 personas, cada una con su cuenta", offer: { label: "Primer mes gratis", priceCop: 0 } },
      { name: "Estudiantes", priceCop: 9_900, members: 1, offer: { label: "Primer mes gratis", priceCop: 0 } },
    ],
    sharing: "Plan Familiar con Compartir en Familia de Apple.",
    source: { url: "https://www.apple.com/co/apple-music/", checkedAt: CHECKED, official: true },
  },
  {
    id: "youtube",
    name: "YouTube Premium",
    category: "musica",
    color: "#FF0000",
    url: "https://www.youtube.com/premium",
    plans: [
      { name: "Individual", priceCop: null, members: 1 },
      { name: "Familiar", priceCop: null, members: 6, detail: "Hasta 6 cuentas del mismo hogar" },
      { name: "Estudiantes", priceCop: null, members: 1 },
    ],
    sharing: "El plan familiar es para personas del mismo hogar.",
    source: { url: "https://www.youtube.com/premium", checkedAt: CHECKED, official: false },
    lankUrl: "https://somoslank.com/",
  },
  {
    id: "gamepass",
    name: "Xbox Game Pass",
    category: "juegos",
    color: "#107C10",
    url: "https://www.xbox.com/es-CO/xbox-game-pass",
    plans: [
      { name: "Essential", priceCop: 29_900, members: 1, detail: "50+ juegos y multijugador en línea" },
      { name: "Premium", priceCop: 39_900, members: 1, detail: "200+ juegos" },
      { name: "Ultimate", priceCop: 49_900, members: 1, detail: "Catálogo completo y EA Play" },
    ],
    sharing: "Una cuenta por suscripción.",
    source: { url: "https://www.noticiascaracol.com/videojuegos/xbox-game-pass-baja-su-precio-en-colombia-y-redefine-su-estrategia-en-2026-rg10", checkedAt: CHECKED, official: false },
  },
  {
    id: "m365",
    name: "Microsoft 365",
    category: "productividad",
    color: "#D83B01",
    url: "https://www.microsoft.com/es-co/microsoft-365/buy/compare-all-microsoft-365-products",
    plans: [
      { name: "Personal", priceCop: 36_999, members: 1, detail: "1 TB en la nube", offer: { label: "1 mes gratis", priceCop: 0 } },
      { name: "Familia", priceCop: 45_999, members: 6, detail: "1 a 6 personas, 2 TB compartidos", offer: { label: "1 mes gratis", priceCop: 0 } },
      { name: "Premium", priceCop: 84_999, members: 6, detail: "Todo lo de Familia + Copilot avanzado" },
    ],
    sharing: "Familia y Premium: hasta 6 personas, cada una con su cuenta.",
    source: { url: "https://www.microsoft.com/es-co/microsoft-365/buy/compare-all-microsoft-365-products", checkedAt: CHECKED, official: true },
  },
  {
    id: "appleone",
    name: "Apple One",
    category: "productividad",
    color: "#6E6E73",
    url: "https://www.apple.com/co/apple-one/",
    plans: [
      { name: "Individual", priceCop: 45_900, members: 1, detail: "Hasta 5 servicios de Apple", offer: { label: "1 mes gratis", priceCop: 0 } },
      { name: "Familiar", priceCop: 62_900, members: 6, detail: "Hasta 6 personas", offer: { label: "1 mes gratis", priceCop: 0 } },
    ],
    sharing: "Plan Familiar con Compartir en Familia de Apple.",
    source: { url: "https://www.apple.com/co/apple-tv-plus/", checkedAt: CHECKED, official: true },
  },

  {
    id: "chatgpt",
    name: "ChatGPT",
    category: "ia",
    color: "#10A37F",
    url: "https://chatgpt.com/pricing",
    plans: [
      { name: "Go", priceCop: 20_900, members: 1, detail: "Precio en pesos anunciado por OpenAI para Colombia" },
      { name: "Plus", priceCop: null, priceUsd: 20, members: 1, detail: "Cobro en dólares en la web" },
      { name: "Pro", priceCop: null, priceUsd: 200, members: 1, detail: "Cobro en dólares en la web" },
    ],
    sharing: "Una cuenta por persona.",
    source: { url: "https://www.infobae.com/tecno/2025/12/16/openai-ya-esta-disponible-en-colombia-anuncian-plan-economico-para-chatgpt-premium/", checkedAt: "2026-12-04", official: false },
  },
  {
    id: "claude",
    name: "Claude",
    category: "ia",
    color: "#D97757",
    url: "https://claude.com/pricing",
    plans: [
      { name: "Pro", priceCop: null, priceUsd: 20, members: 1, detail: "US$17 al mes si pagas el año" },
      { name: "Max 5x", priceCop: null, priceUsd: 100, members: 1, detail: "5 veces el uso de Pro" },
      { name: "Max 20x", priceCop: null, priceUsd: 200, members: 1, detail: "20 veces el uso de Pro" },
    ],
    sharing: "Una cuenta por persona.",
    source: { url: "https://support.claude.com/en/articles/11049744-how-much-does-the-max-plan-cost", checkedAt: "2026-12-04", official: true },
  },
  {
    id: "googleai",
    name: "Google AI (Gemini)",
    category: "ia",
    color: "#4285F4",
    url: "https://gemini.google/co/subscriptions/?hl=es-419",
    plans: [
      { name: "AI Plus", priceCop: 19_900, members: 1 },
      { name: "AI Pro", priceCop: 79_000, members: 1, detail: "Gemini con los modelos Pro y 5 TB de almacenamiento" },
    ],
    sharing: "El almacenamiento de Google One se comparte con el grupo familiar de Google.",
    source: { url: "https://gemini.google/co/subscriptions/?hl=es-419", checkedAt: "2026-12-04", official: true },
  },
  {
    id: "perplexity",
    name: "Perplexity",
    category: "ia",
    color: "#1F6F7A",
    url: "https://www.perplexity.ai/pro",
    plans: [
      { name: "Pro", priceCop: null, priceUsd: 20, members: 1, detail: "US$200 al año" },
      { name: "Max", priceCop: null, priceUsd: 200, members: 1 },
    ],
    sharing: "Una cuenta por persona.",
    source: { url: "https://www.perplexity.ai/pro", checkedAt: "2026-12-04", official: false },
  },
];

/** Fecha de hoy en Colombia, AAAA-MM-DD. */
export function todayInBogota(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now);
}

export function isOfferActive(offer: SubOffer | undefined, today: string): offer is SubOffer {
  return !!offer && (!offer.until || offer.until >= today);
}

/** Cuánto le toca a cada persona si el plan se usa completo. */
export function perPerson(plan: SubPlan): number | null {
  if (plan.priceCop === null) return null;
  return Math.round(plan.priceCop / Math.max(plan.members, 1));
}

/**
 * Desglose de IVA. Los precios publicados en pesos ya incluyen el 19 %; los que se cobran en dólares
 * se pasan a pesos con la TRM y se les suma el IVA que el banco retiene al pagar.
 */
export function planBreakdown(plan: SubPlan): PriceBreakdown | null {
  if (plan.priceUsd !== undefined && plan.usdCop) {
    return computeTax({ amount: plan.priceUsd, currency: "USD", fxToCop: plan.usdCop, includesTax: false, productType: "suscripcion" });
  }
  if (plan.priceCop === null) return null;
  return computeTax({ amount: plan.priceCop, currency: "COP", fxToCop: 1, includesTax: true, productType: "suscripcion" });
}

/** Llena el precio en pesos de los planes que cobran en dólares, con la TRM del día. */
export function withUsdPrices(usdCop: number, services = SUBSCRIPTIONS): SubService[] {
  return services.map((s) => ({
    ...s,
    plans: s.plans.map((p) => {
      if (p.priceUsd === undefined) return p;
      const priced = { ...p, usdCop };
      return { ...priced, priceCop: planBreakdown(priced)!.total };
    }),
  }));
}

export interface ActiveOffer {
  service: SubService;
  plan: SubPlan;
  offer: SubOffer;
}

export function activeOffers(today: string, services = SUBSCRIPTIONS): ActiveOffer[] {
  return services.flatMap((service) =>
    service.plans.filter((p) => isOfferActive(p.offer, today)).map((plan) => ({ service, plan, offer: plan.offer! })),
  );
}

/** El plan más barato por persona de cada servicio (para ordenar y destacar). */
export function cheapestPerPerson(service: SubService): number | null {
  const values = service.plans.map(perPerson).filter((v): v is number => v !== null);
  return values.length ? Math.min(...values) : null;
}
