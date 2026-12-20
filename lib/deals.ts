import { unstable_cache } from "next/cache";
import { getUsdCop } from "./fx";
import { epicElementToDeal, fetchEpicPromotions } from "./epic";
import { falabellaResultToDeal, fetchFalabella } from "./falabella";
import { fetchGog, gogProductToDeal } from "./gog";
import { fetchHomecenter, homecenterResultToDeal } from "./homecenter";
import { fetchPlayStationDeals, psProductToDeal } from "./playstation";
import { fetchShopifyCatalog, fetchShopifySearch, fromCatalog, fromSuggest, shopifyItemToDeal } from "./shopify";
import { fetchSteam, steamRowToDeal } from "./steam";
import { storeById, storesFor, type StoreConfig } from "./stores";
import type { Category, Deal, SearchResult, SourceStatus } from "./types";
import { fetchVtexProducts, matchesQuery, matchesText, normalizeVtexProduct } from "./vtex";

export const DAILY_TAG = "ofertas-del-dia";

/** Búsquedas con las que se arma la vitrina diaria. */
export const FEATURED_QUERIES: Record<"tecnologia" | "ropa" | "libros", string[]> = {
  tecnologia: ["portatil", "celular", "televisor", "audifonos", "tablet", "smartwatch", "monitor", "consola"],
  ropa: ["camisa", "jean", "chaqueta", "vestido", "tenis", "blusa", "buzo", "pantalon"],
  // Solo se usan en tiendas de libros sin `catalogPaths`.
  libros: ["novela", "libro", "cuentos", "historia", "infantil", "autoayuda"],
};

/** Ejecuta tareas con un máximo de `limit` en paralelo. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: "fulfilled", value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: "rejected", reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function dedupe(deals: Deal[]): Deal[] {
  const seen = new Map<string, Deal>();
  for (const d of deals) {
    const prev = seen.get(d.id);
    if (!prev || d.price.total < prev.price.total) seen.set(d.id, d);
  }
  return [...seen.values()];
}

/** Orden por defecto: mejor descuento real primero; los descuentos sospechosos van después. */
export function rankDeals(deals: Deal[]): Deal[] {
  return [...deals].sort(
    (a, b) => Number(a.suspicious) - Number(b.suspicious) || b.discountPct - a.discountPct || b.savings - a.savings,
  );
}

const COLORS = new Set(
  "negro negra blanco blanca gris azul rojo roja verde rosado rosada rosa morado morada amarillo amarilla naranja beige cafe plateado plateada dorado dorada lila violeta crema vino marfil champagne grafito turquesa celeste fucsia oliva caqui kaki mostaza coral menta arena multicolor estampado".split(" "),
);

/** Clave para agrupar variantes de color del mismo producto en la misma tienda. */
function variantKey(d: Deal): string {
  const words = d.title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !COLORS.has(w))
    .slice(0, 6)
    .join(" ");
  return `${d.storeId}|${d.price.total}|${words}`;
}

export function collapseVariants(deals: Deal[]): Deal[] {
  const seen = new Set<string>();
  return deals.filter((d) => {
    const k = variantKey(d);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Intercala tiendas (ya ordenadas por ranking) para que ninguna acapare la vitrina. */
export function interleaveByStore(deals: Deal[]): Deal[] {
  const queues = new Map<string, Deal[]>();
  for (const d of deals) {
    const q = queues.get(d.storeId) ?? [];
    q.push(d);
    queues.set(d.storeId, q);
  }
  const out: Deal[] = [];
  while (out.length < deals.length) {
    for (const q of queues.values()) {
      const d = q.shift();
      if (d) out.push(d);
    }
  }
  return out;
}

interface Job {
  store: StoreConfig;
  query: string;
  category: Category | "todo";
  /** "search": lo que escribió la persona. "daily": la vitrina del día. */
  mode: "search" | "daily";
}

const isDeal = (d: Deal | null): d is Deal => d !== null;

/** PlayStation no tiene búsqueda pública: se traen las 300 ofertas más vendidas y se filtra aquí. */
const getPlayStationDeals = unstable_cache(
  async (usdCop: number) => {
    const store = storeById("playstation")!;
    return (await fetchPlayStationDeals(300)).map((p) => psProductToDeal(p, store, usdCop)).filter(isDeal);
  },
  ["ps-deals-v2"],
  { revalidate: 60 * 60 * 3, tags: [DAILY_TAG] },
);

const getEpicDeals = unstable_cache(
  async () => {
    const store = storeById("epic")!;
    return (await fetchEpicPromotions()).map((e) => epicElementToDeal(e, store)).filter(isDeal);
  },
  ["epic-deals-v1"],
  { revalidate: 60 * 60 * 3, tags: [DAILY_TAG] },
);

async function fetchJob(job: Job, usdCop: number): Promise<Deal[]> {
  const { store, query, mode } = job;
  const daily = mode === "daily";
  const path = job.category === "todo" ? undefined : store.catalogPaths?.[job.category];
  switch (store.kind) {
    case "vtex": {
      const products = await fetchVtexProducts(
        store,
        query,
        daily ? { count: query ? 12 : path ? 50 : 40, orderBy: "OrderByBestDiscountDESC", path } : { count: 24, path },
      );
      return products
        .filter((p) => daily || matchesQuery(p, query))
        .map((p) => normalizeVtexProduct(p, store, usdCop))
        .filter(isDeal);
    }
    case "shopify": {
      // Vitrina: el catálogo publicado (250 productos) y se quedan los rebajados.
      // Búsqueda: el buscador predictivo de la tienda (máximo 10 resultados).
      const items = daily
        ? (await fetchShopifyCatalog(store)).map(fromCatalog)
        : (await fetchShopifySearch(store, query)).map(fromSuggest);
      const deals = items.map((i) => (i ? shopifyItemToDeal(i, store, usdCop) : null)).filter(isDeal);
      return daily ? deals.filter((d) => d.discountPct > 0) : deals.filter((d) => matchesText(`${d.title} ${d.brand}`, query));
    }
    case "homecenter": {
      const deals = (await fetchHomecenter(store, query)).map((r) => homecenterResultToDeal(r, store)).filter(isDeal);
      return daily ? deals : deals.filter((d) => matchesText(`${d.title} ${d.brand}`, query));
    }
    case "gog": {
      const products = await fetchGog(daily ? { discounted: true, count: 80 } : { term: query, count: 30 });
      const deals = products.map((p) => gogProductToDeal(p, store, usdCop)).filter(isDeal);
      return daily ? deals.filter((d) => d.discountPct > 0) : deals.filter((d) => matchesText(d.title, query));
    }
    case "falabella": {
      const deals = (await fetchFalabella(query)).map((r) => falabellaResultToDeal(r, store)).filter(isDeal);
      return daily ? deals : deals.filter((d) => matchesText(`${d.title} ${d.brand}`, query));
    }
    case "steam": {
      const rows = await fetchSteam(daily ? { specials: true, count: 80 } : { term: query, count: 30 });
      const deals = rows.map((r) => steamRowToDeal(r, store));
      return daily ? deals.filter((d) => d.discountPct > 0) : deals.filter((d) => matchesText(d.title, query));
    }
    case "playstation": {
      const deals = await getPlayStationDeals(Math.round(usdCop));
      return daily ? deals.slice(0, 120) : deals.filter((d) => matchesText(d.title, query));
    }
    case "epic": {
      const deals = await getEpicDeals();
      return daily ? deals : deals.filter((d) => matchesText(d.title, query));
    }
  }
}

async function runJobs(jobs: Job[]): Promise<{ deals: Deal[]; sources: SourceStatus[] }> {
  const fx = await getUsdCop();
  const settled = await pool(jobs, 8, async (job) =>
    (await fetchJob(job, fx.usdCop)).filter((d) => job.category === "todo" || d.category === job.category),
  );

  const byStore = new Map<string, SourceStatus>();
  const deals: Deal[] = [];
  settled.forEach((r, i) => {
    const { store } = jobs[i];
    const s = byStore.get(store.id) ?? { storeId: store.id, storeName: store.name, ok: false, count: 0 };
    if (r.status === "fulfilled") {
      s.ok = true;
      s.count += r.value.length;
      deals.push(...r.value);
    } else if (!s.ok) {
      s.error = r.reason instanceof Error ? r.reason.message : "Error";
    }
    byStore.set(store.id, s);
  });
  return { deals: dedupe(deals), sources: [...byStore.values()] };
}

/** Búsqueda en vivo en todas las tiendas de la categoría. */
async function searchLive(query: string, category: Category | "todo"): Promise<SearchResult> {
  const jobs: Job[] = storesFor(category).map((store) => ({ store, query, category, mode: "search" }));
  const { deals, sources } = await runJobs(jobs);
  if (sources.every((s) => !s.ok)) throw new Error("Ninguna tienda respondió");
  // "Recomendado" en búsqueda = relevancia de cada tienda, intercalando tiendas.
  return { query, category, deals: interleaveByStore(collapseVariants(deals)), sources, fetchedAt: new Date().toISOString() };
}

/** Cachea cada búsqueda 15 minutos para no golpear a las tiendas con cada tecla. */
const searchCached = unstable_cache(searchLive, ["search-v13"], { revalidate: 60 * 15, tags: ["search"] });

export function normalizeQuery(q: string): string {
  return q.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase().slice(0, 80);
}

export async function searchDeals(rawQuery: string, category: Category | "todo"): Promise<SearchResult> {
  return searchCached(normalizeQuery(rawQuery), category);
}

/**
 * Busca en una sola tienda, sin caché. La usa el job diario para ver el precio de hoy de los productos con alerta
 * que nadie vio en la vitrina ni en las búsquedas. Una tienda caída devuelve una lista vacía.
 */
export async function searchStore(storeId: string, rawQuery: string, category: Category): Promise<Deal[]> {
  const store = storeById(storeId);
  const query = normalizeQuery(rawQuery);
  if (!store || !query) return [];
  const { deals } = await runJobs([{ store, query, category, mode: "search" }]);
  return deals;
}

/** Búsqueda corta a partir del nombre de un producto: las primeras palabras, sin símbolos. */
export function titleQuery(title: string, words = 6): string {
  return normalizeQuery(
    title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\p{L}\p{N} ]/gu, " "),
  )
    .split(" ")
    .filter(Boolean)
    .slice(0, words)
    .join(" ");
}

/** Vitrina diaria: las búsquedas destacadas ordenadas por mayor descuento. */
async function buildDailyDeals(): Promise<SearchResult> {
  const jobs: Job[] = [];
  for (const category of ["tecnologia", "ropa", "libros"] as const) {
    for (const store of storesFor(category)) {
      // Una marca de ropa vende solo ropa: basta una consulta a todo su catálogo ordenado por descuento.
      // Shopify y las tiendas VTEX de catálogo completo (Garmin) igual: todo es de su categoría.
      // Las tiendas mixtas (Jumbo, Falabella, Homecenter) necesitan las búsquedas destacadas para no traer de todo.
      const brandStore =
        store.kind === "shopify" ||
        (store.kind === "vtex" && store.categories.length === 1 && (store.categories[0] === "ropa" || !!store.wholeCatalog));
      // Con ruta de categoría (libros en Panamericana y Jumbo) basta una consulta a esa sección.
      const queries = brandStore || store.catalogPaths?.[category] ? [""] : FEATURED_QUERIES[category];
      for (const query of queries) jobs.push({ store, query, category, mode: "daily" });
    }
  }
  // Epic primero: sus juegos gratis de la semana encabezan la sección.
  for (const id of ["epic", "steam", "playstation", "gog"]) {
    jobs.push({ store: storeById(id)!, query: "", category: "juegos", mode: "daily" });
  }
  const { deals, sources } = await runJobs(jobs);
  if (deals.length === 0) throw new Error("Sin ofertas: no se cachea un resultado vacío");

  const top = (c: Category) =>
    interleaveByStore(collapseVariants(rankDeals(deals.filter((d) => d.category === c && d.discountPct >= 10)))).slice(0, c === "ropa" ? 96 : 72);
  // En juegos se respeta el orden de cada tienda (más vendidos/destacados) en vez de ordenar por % de descuento.
  const games = interleaveByStore(deals.filter((d) => d.category === "juegos" && d.discountPct >= 10)).slice(0, 90);

  return {
    query: "",
    category: "todo",
    deals: [...top("tecnologia"), ...top("ropa"), ...top("libros"), ...games],
    sources,
    fetchedAt: new Date().toISOString(),
  };
}

export const getDailyDeals = unstable_cache(buildDailyDeals, ["daily-deals-v12"], {
  revalidate: 60 * 60 * 24,
  tags: [DAILY_TAG],
});
