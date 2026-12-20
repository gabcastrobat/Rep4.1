import { db, ensureSchema, hasDatabase } from "./db";
import { bogotaDay } from "./health";
import type { Deal, PriceInsight, SearchResult } from "./types";

/**
 * Historial de precios: cada día se guarda el precio más bajo que se vio de cada producto (la vitrina del job diario,
 * las búsquedas de la gente y la revisión de alertas). Con eso cada tarjeta puede decir algo que la tienda no dice:
 * si el precio de hoy es de verdad el más bajo, si hace poco estuvo más barato o si el "antes" lleva semanas igual.
 */

/** Días hacia atrás que se miran para opinar sobre un precio. */
export const INSIGHT_WINDOW_DAYS = 30;
/** Días que se guardan en la tabla: medio año alcanza para ver temporadas (Black Friday, prima, regreso a clases). */
export const KEEP_DAYS = 180;
/** Para decir "el más bajo en N días" hay que haberlo seguido al menos una semana. */
const MIN_LOWEST_SPAN = 7;
/** Para decir "lleva N días a este precio" hacen falta varias semanas y varios días vistos. */
const STEADY_MIN_SPAN = 14;
const STEADY_MIN_POINTS = 10;
/** Diferencias menores al 2 % son ruido (redondeos, TRM de juegos en dólares). */
const NOISE = 0.02;
/** "Hace poco estuvo más barato" solo si fue al menos un 3 % menos. */
const CHEAPER = 0.03;

/** Clave estable del producto: Steam, GOG, Epic y PlayStation usan ids sin el prefijo de la tienda. */
export function priceKey(d: Pick<Deal, "id" | "storeId">): string {
  return d.id.startsWith(`${d.storeId}:`) ? d.id : `${d.storeId}:${d.id}`;
}

export interface PricePoint {
  /** YYYY-MM-DD, hora Colombia. */
  day: string;
  price: number;
}

/** Días enteros de `from` a `to` (ambos YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/**
 * Qué decir del precio de hoy según los días anteriores (no cuenta el día de hoy). `null` si no hay nada útil que
 * decir o pocos datos. `discounted`: la tienda muestra un precio "antes"; sin eso, un precio quieto no es noticia.
 */
export function priceInsight(current: number, points: PricePoint[], today: string, discounted = true): PriceInsight | null {
  if (!(current > 0)) return null;
  const past = points.filter((p) => p.day < today && daysBetween(p.day, today) <= INSIGHT_WINDOW_DAYS && p.price > 0);
  if (!past.length) return null;

  // El más barato; si hay empate, el más reciente.
  const cheapest = past.reduce((a, b) => (b.price < a.price || (b.price === a.price && b.day > a.day) ? b : a));
  if (cheapest.price < current * (1 - CHEAPER)) return { kind: "cheaper-before", day: cheapest.day, price: cheapest.price };

  const first = past.reduce((a, b) => (b.day < a.day ? b : a));
  const span = Math.min(daysBetween(first.day, today), INSIGHT_WINDOW_DAYS);
  const highest = Math.max(...past.map((p) => p.price));

  const steady = past.every((p) => Math.abs(p.price - current) <= current * NOISE);
  if (steady) {
    return discounted && span >= STEADY_MIN_SPAN && new Set(past.map((p) => p.day)).size >= STEADY_MIN_POINTS
      ? { kind: "steady", days: span }
      : null;
  }
  if (span >= MIN_LOWEST_SPAN && current <= cheapest.price && current < highest * (1 - NOISE)) return { kind: "lowest", days: span };
  return null;
}

/** Guarda el precio de hoy de cada producto (el más bajo si se ve varias veces). Devuelve cuántos guardó. */
export async function recordPrices(deals: Deal[], day = bogotaDay()): Promise<number> {
  if (!hasDatabase() || !deals.length) return 0;
  const byKey = new Map<string, { k: string; p: number; r: number | null }>();
  for (const d of deals) {
    const price = Math.round(d.price.total);
    if (!Number.isFinite(price) || price < 0) continue;
    const k = priceKey(d);
    const prev = byKey.get(k);
    if (!prev || price < prev.p) byKey.set(k, { k, p: price, r: d.referencePrice ? Math.round(d.referencePrice) : null });
  }
  const rows = [...byKey.values()];
  await ensureSchema();
  for (let i = 0; i < rows.length; i += 500) {
    await db().query(
      `INSERT INTO price_history (deal_key, day, price_cop, reference_cop)
       SELECT r.k, $1::date, r.p, r.r FROM jsonb_to_recordset($2::jsonb) AS r(k text, p integer, r integer)
       ON CONFLICT (deal_key, day) DO UPDATE SET
         reference_cop = CASE WHEN EXCLUDED.price_cop < price_history.price_cop THEN EXCLUDED.reference_cop ELSE price_history.reference_cop END,
         price_cop = LEAST(price_history.price_cop, EXCLUDED.price_cop)`,
      [day, JSON.stringify(rows.slice(i, i + 500))],
    );
  }
  return rows.length;
}

/** Historial de los últimos `days` días (incluido hoy) de cada clave. */
export async function priceHistory(keys: string[], today = bogotaDay(), days = INSIGHT_WINDOW_DAYS): Promise<Map<string, PricePoint[]>> {
  const out = new Map<string, PricePoint[]>();
  if (!hasDatabase() || !keys.length) return out;
  await ensureSchema();
  const { rows } = await db().query<{ deal_key: string; day: string; price_cop: number }>(
    `SELECT deal_key, to_char(day, 'YYYY-MM-DD') AS day, price_cop FROM price_history
     WHERE deal_key = ANY($1::text[]) AND day >= $2::date - $3::integer AND day <= $2::date
     ORDER BY day`,
    [[...new Set(keys)], today, days],
  );
  for (const r of rows) {
    const list = out.get(r.deal_key) ?? [];
    list.push({ day: r.day, price: r.price_cop });
    out.set(r.deal_key, list);
  }
  return out;
}

/** Le pone a cada oferta lo que dice su historial. Nunca falla: sin base de datos o con error, devuelve lo mismo. */
export async function withInsights(result: SearchResult, today = bogotaDay()): Promise<SearchResult> {
  if (!hasDatabase() || !result.deals.length) return result;
  try {
    const history = await priceHistory(result.deals.map(priceKey), today);
    if (!history.size) return result;
    const deals = result.deals.map((d) => {
      const insight = priceInsight(d.price.total, history.get(priceKey(d)) ?? [], today, d.discountPct > 0);
      return insight ? { ...d, insight } : d;
    });
    return { ...result, deals };
  } catch (err) {
    console.warn("[historial] no se pudo leer:", err instanceof Error ? err.message : err);
    return result;
  }
}

/** Borra lo que tenga más de medio año. */
export async function pruneHistory(keepDays = KEEP_DAYS): Promise<number> {
  if (!hasDatabase()) return 0;
  await ensureSchema();
  const { rowCount } = await db().query("DELETE FROM price_history WHERE day < current_date - $1::integer", [keepDays]);
  return rowCount ?? 0;
}
