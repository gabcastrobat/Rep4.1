import { unstable_cache } from "next/cache";
import { getUsdCop } from "./fx";
import { storesFor, type StoreConfig } from "./stores";
import type { Category, Deal, SearchResult, SourceStatus } from "./types";
import { fetchVtexProducts, matchesQuery, normalizeVtexProduct } from "./vtex";

export const DAILY_TAG = "ofertas-del-dia";

/** Búsquedas con las que se arma la vitrina diaria. */
export const FEATURED_QUERIES: Record<Category, string[]> = {
  tecnologia: ["portatil", "celular", "televisor", "audifonos", "tablet", "smartwatch", "monitor", "consola"],
  ropa: ["camisa", "jean", "chaqueta", "vestido", "tenis", "blusa", "buzo", "pantalon"],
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
}

async function runJobs(
  jobs: Job[],
  count: number,
  orderBy: string | undefined,
  strict = false,
): Promise<{ deals: Deal[]; sources: SourceStatus[] }> {
  const fx = await getUsdCop();
  const settled = await pool(jobs, 8, async (job) => {
    const products = await fetchVtexProducts(job.store, job.query, { count, orderBy });
    return products
      .filter((p) => !strict || matchesQuery(p, job.query))
      .map((p) => normalizeVtexProduct(p, job.store, fx.usdCop))
      .filter((d): d is Deal => d !== null && (job.category === "todo" || d.category === job.category));
  });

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
  const jobs = storesFor(category).map((store) => ({ store, query, category }));
  const { deals, sources } = await runJobs(jobs, 24, undefined, true);
  if (sources.every((s) => !s.ok)) throw new Error("Ninguna tienda respondió");
  // "Recomendado" en búsqueda = relevancia de cada tienda, intercalando tiendas.
  return { query, category, deals: interleaveByStore(collapseVariants(deals)), sources, fetchedAt: new Date().toISOString() };
}

/** Cachea cada búsqueda 15 minutos para no golpear a las tiendas con cada tecla. */
const searchCached = unstable_cache(searchLive, ["search-v3"], { revalidate: 60 * 15, tags: ["search"] });

export function normalizeQuery(q: string): string {
  return q.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase().slice(0, 80);
}

export async function searchDeals(rawQuery: string, category: Category | "todo"): Promise<SearchResult> {
  return searchCached(normalizeQuery(rawQuery), category);
}

/** Vitrina diaria: las búsquedas destacadas ordenadas por mayor descuento. */
async function buildDailyDeals(): Promise<SearchResult> {
  const jobs: Job[] = [];
  for (const category of ["tecnologia", "ropa"] as Category[]) {
    for (const store of storesFor(category)) {
      for (const query of FEATURED_QUERIES[category]) jobs.push({ store, query, category });
    }
  }
  const { deals, sources } = await runJobs(jobs, 12, "OrderByBestDiscountDESC");
  if (deals.length === 0) throw new Error("Sin ofertas: no se cachea un resultado vacío");

  const top = (c: Category) =>
    interleaveByStore(collapseVariants(rankDeals(deals.filter((d) => d.category === c && d.discountPct >= 10)))).slice(0, 72);

  return {
    query: "",
    category: "todo",
    deals: [...top("tecnologia"), ...top("ropa")],
    sources,
    fetchedAt: new Date().toISOString(),
  };
}

export const getDailyDeals = unstable_cache(buildDailyDeals, ["daily-deals-v1"], {
  revalidate: 60 * 60 * 24,
  tags: [DAILY_TAG],
});
