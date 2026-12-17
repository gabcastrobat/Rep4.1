import { db, ensureSchema, hasDatabase } from "./db";
import { storeById } from "./stores";
import type { SourceStatus } from "./types";

/**
 * Salud de las tiendas: cada mañana el job guarda cuántos productos trajo cada tienda para la vitrina. Si una tienda
 * falla o trae 0 productos varios días seguidos, casi siempre es que cambió su sitio o su API y hay que revisar el
 * conector en `lib/`. Se ve en `/admin/salud` y llega un correo a ADMIN_EMAILS.
 */

/** Días seguidos en problemas para mandar alerta. */
export const ALERT_AFTER_DAYS = 2;

/** Fecha de hoy en Colombia (YYYY-MM-DD): el job corre a las 6 a. m. hora Colombia. */
export function bogotaDay(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(d);
}

export interface HealthRow {
  day: string;
  storeId: string;
  ok: boolean;
  count: number;
  error?: string;
}

export async function saveSourceHealth(day: string, sources: SourceStatus[]): Promise<void> {
  if (!hasDatabase() || !sources.length) return;
  await ensureSchema();
  await db().query(
    `INSERT INTO source_health (day, store_id, ok, count, error)
     SELECT $1::date, s.store_id, s.ok, s.count, s.error
     FROM jsonb_to_recordset($2::jsonb) AS s(store_id text, ok boolean, count integer, error text)
     ON CONFLICT (day, store_id) DO UPDATE SET ok = EXCLUDED.ok, count = EXCLUDED.count, error = EXCLUDED.error`,
    [day, JSON.stringify(sources.map((s) => ({ store_id: s.storeId, ok: s.ok, count: s.count, error: s.error?.slice(0, 300) ?? null })))],
  );
}

export async function recentHealth(days = 7, today = bogotaDay()): Promise<HealthRow[]> {
  if (!hasDatabase()) return [];
  await ensureSchema();
  const { rows } = await db().query<{ day: string; store_id: string; ok: boolean; count: number; error: string | null }>(
    `SELECT to_char(day, 'YYYY-MM-DD') AS day, store_id, ok, count, error FROM source_health
     WHERE day > $1::date - $2::integer AND day <= $1::date ORDER BY day DESC, store_id`,
    [today, days],
  );
  return rows.map((r) => ({ day: r.day, storeId: r.store_id, ok: r.ok, count: r.count, error: r.error ?? undefined }));
}

const unhealthy = (r: HealthRow) => !r.ok || r.count === 0;

/** Días anteriores a `day` (YYYY-MM-DD), del más reciente al más viejo, incluido `day`. */
export function lastDays(day: string, n: number): string[] {
  const base = Date.parse(`${day}T12:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(base - i * 86_400_000).toISOString().slice(0, 10));
}

export interface FailingStore {
  storeId: string;
  storeName: string;
  /** Error del último día, si hubo. */
  error?: string;
}

/**
 * Tiendas en problemas (fallaron o trajeron 0) cada uno de los últimos `days` días, terminando en `today`.
 * Un día sin registro no cuenta como problema (pudo no correr el job).
 */
export function failingStores(rows: HealthRow[], today: string, days = ALERT_AFTER_DAYS): FailingStore[] {
  const wanted = lastDays(today, days);
  const byStore = new Map<string, Map<string, HealthRow>>();
  for (const r of rows) {
    const m = byStore.get(r.storeId) ?? new Map<string, HealthRow>();
    m.set(r.day, r);
    byStore.set(r.storeId, m);
  }
  const out: FailingStore[] = [];
  for (const [storeId, m] of byStore) {
    if (!wanted.every((d) => m.has(d) && unhealthy(m.get(d)!))) continue;
    out.push({ storeId, storeName: storeById(storeId)?.name ?? storeId, error: m.get(today)?.error });
  }
  return out.sort((a, b) => a.storeName.localeCompare(b.storeName, "es"));
}
