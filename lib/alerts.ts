import { MAX_ALERTS, parsePrice } from "./alert-rules";
import { db, ensureSchema, hasDatabase } from "./db";
import { parseOutbound } from "./outbound";
import { storeById } from "./stores";
import type { Category } from "./types";

export { MAX_ALERTS, parsePrice, suggestedTarget } from "./alert-rules";

/**
 * Alertas de precio: "avísame cuando este portátil baje de $2.500.000". Cada mañana el job diario mira el precio de
 * hoy de cada producto vigilado (lib/price-history.ts) y, si llegó a la meta, le manda un correo al usuario y la
 * alerta queda cumplida. El usuario las ve, cambia o borra en /alertas.
 */

const CATEGORIES = new Set<Category>(["tecnologia", "ropa", "libros", "juegos"]);

export interface AlertInput {
  dealKey: string;
  storeId: string;
  category: Category;
  title: string;
  url: string;
  image?: string;
  /** Precio que tenía cuando se creó la alerta. */
  price: number;
  /** Avisar cuando el precio sea igual o menor a este. */
  target: number;
}

export interface PriceAlert {
  id: number;
  dealKey: string;
  storeId: string;
  storeName: string;
  category: Category;
  title: string;
  url: string;
  image?: string;
  createdPrice: number;
  target: number;
  lastPrice?: number;
  lastSeenDay?: string;
  active: boolean;
  notifiedAt?: string;
  notifiedPrice?: number;
  createdAt: string;
}

/**
 * Valida lo que manda el navegador. Los datos del producto vienen del cliente, así que el enlace tiene que ser de
 * la misma tienda (va en un correo nuestro) y la meta, menor que el precio actual.
 */
export function parseAlertInput(body: unknown): { ok: true; value: AlertInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const storeId = str(b.storeId, 40);
  const store = storeById(storeId);
  if (!store) return { ok: false, error: "Tienda desconocida." };
  const id = str(b.id, 200);
  if (!id) return { ok: false, error: "Falta el producto." };
  const dealKey = id.startsWith(`${storeId}:`) ? id : `${storeId}:${id}`;
  const category = str(b.category, 20) as Category;
  if (!CATEGORIES.has(category)) return { ok: false, error: "Categoría desconocida." };
  const title = str(b.title, 200);
  if (!title) return { ok: false, error: "Falta el nombre del producto." };
  const out = parseOutbound(str(b.url, 2000));
  if (!out || out.destination.id !== storeId) return { ok: false, error: "El enlace no es de la tienda." };
  const imageRaw = str(b.image, 2000);
  const image = /^https:\/\/[^\s"'<>]+$/.test(imageRaw) ? imageRaw : undefined;
  const price = parsePrice(b.price);
  if (!(price > 0)) return { ok: false, error: "Este producto no tiene precio para vigilar." };
  const target = parsePrice(b.target);
  if (!(target > 0)) return { ok: false, error: "Escribe el precio al que quieres que te avisemos." };
  if (target >= price) return { ok: false, error: "La meta tiene que ser menor que el precio de hoy." };
  return { ok: true, value: { dealKey, storeId, category, title, url: out.url.toString(), image, price, target } };
}

interface AlertRow {
  id: string;
  deal_key: string;
  store_id: string;
  category: string;
  title: string;
  url: string;
  image: string | null;
  created_price_cop: number;
  target_price_cop: number;
  last_price_cop: number | null;
  last_seen_day: string | null;
  active: boolean;
  notified_at: Date | null;
  notified_price_cop: number | null;
  created_at: Date;
}

/** Columnas de `price_alerts`, con el alias de la tabla si la consulta tiene joins. */
function columns(t = ""): string {
  const p = t ? `${t}.` : "";
  return `${p}id, ${p}deal_key, ${p}store_id, ${p}category, ${p}title, ${p}url, ${p}image, ${p}created_price_cop,
    ${p}target_price_cop, ${p}last_price_cop, to_char(${p}last_seen_day, 'YYYY-MM-DD') AS last_seen_day, ${p}active,
    ${p}notified_at, ${p}notified_price_cop, ${p}created_at`;
}
const COLUMNS = columns();

function toAlert(r: AlertRow): PriceAlert {
  return {
    id: Number(r.id),
    dealKey: r.deal_key,
    storeId: r.store_id,
    storeName: storeById(r.store_id)?.name ?? r.store_id,
    category: r.category as Category,
    title: r.title,
    url: r.url,
    image: r.image ?? undefined,
    createdPrice: r.created_price_cop,
    target: r.target_price_cop,
    lastPrice: r.last_price_cop ?? undefined,
    lastSeenDay: r.last_seen_day ?? undefined,
    active: r.active,
    notifiedAt: r.notified_at?.toISOString(),
    notifiedPrice: r.notified_price_cop ?? undefined,
    createdAt: r.created_at.toISOString(),
  };
}

/**
 * Crea la alerta, o la actualiza y la vuelve a activar si ya existía para ese producto.
 * `limit`: el usuario ya tiene el máximo de alertas activas.
 */
export async function upsertAlert(userId: string, a: AlertInput): Promise<{ ok: true; alert: PriceAlert; created: boolean } | { ok: false; reason: "limit" }> {
  await ensureSchema();
  const { rows: count } = await db().query<{ n: string; mine: boolean }>(
    `SELECT count(*) FILTER (WHERE active) AS n, bool_or(deal_key = $2) AS mine FROM price_alerts WHERE user_id = $1`,
    [userId, a.dealKey],
  );
  if (!count[0]?.mine && Number(count[0]?.n ?? 0) >= MAX_ALERTS) return { ok: false, reason: "limit" };
  const { rows } = await db().query<AlertRow & { inserted: boolean }>(
    `INSERT INTO price_alerts (user_id, deal_key, store_id, category, title, url, image, created_price_cop, target_price_cop, last_price_cop, last_seen_day)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $8, NULL)
     ON CONFLICT (user_id, deal_key) DO UPDATE SET
       title = EXCLUDED.title, url = EXCLUDED.url, image = EXCLUDED.image, category = EXCLUDED.category,
       created_price_cop = EXCLUDED.created_price_cop, target_price_cop = EXCLUDED.target_price_cop,
       active = true, notified_at = NULL, notified_price_cop = NULL
     RETURNING ${COLUMNS}, (xmax = 0) AS inserted`,
    [userId, a.dealKey, a.storeId, a.category, a.title, a.url, a.image ?? null, a.price, a.target],
  );
  return { ok: true, alert: toAlert(rows[0]), created: rows[0].inserted };
}

export async function listAlerts(userId: string): Promise<PriceAlert[]> {
  if (!hasDatabase()) return [];
  await ensureSchema();
  const { rows } = await db().query<AlertRow>(
    `SELECT ${COLUMNS} FROM price_alerts WHERE user_id = $1 ORDER BY active DESC, created_at DESC`,
    [userId],
  );
  return rows.map(toAlert);
}

export async function deleteAlert(userId: string, id: number): Promise<boolean> {
  await ensureSchema();
  const { rowCount } = await db().query("DELETE FROM price_alerts WHERE id = $1 AND user_id = $2", [id, userId]);
  return (rowCount ?? 0) > 0;
}

/** Cambia la meta y vuelve a activar la alerta (también una que ya avisó). */
export async function retargetAlert(userId: string, id: number, target: number): Promise<boolean> {
  if (!(Number.isInteger(target) && target > 0)) return false;
  await ensureSchema();
  const { rows: active } = await db().query<{ n: string }>(
    "SELECT count(*) AS n FROM price_alerts WHERE user_id = $1 AND active AND id <> $2",
    [userId, id],
  );
  if (Number(active[0].n) >= MAX_ALERTS) return false;
  const { rowCount } = await db().query(
    `UPDATE price_alerts SET target_price_cop = $3, active = true, notified_at = NULL, notified_price_cop = NULL
     WHERE id = $1 AND user_id = $2`,
    [id, userId, target],
  );
  return (rowCount ?? 0) > 0;
}

/** Un producto vigilado que hoy nadie vio: el job lo busca en su tienda. */
export interface WatchedDeal {
  dealKey: string;
  storeId: string;
  category: Category;
  title: string;
}

/** Productos con alertas activas sin precio de hoy, los que más gente vigila primero. */
export async function unseenWatchedDeals(day: string, limit: number): Promise<WatchedDeal[]> {
  await ensureSchema();
  const { rows } = await db().query<{ deal_key: string; store_id: string; category: string; title: string }>(
    `SELECT a.deal_key, min(a.store_id) AS store_id, min(a.category) AS category, min(a.title) AS title
     FROM price_alerts a
     WHERE a.active AND NOT EXISTS (SELECT 1 FROM price_history h WHERE h.deal_key = a.deal_key AND h.day = $1::date)
     GROUP BY a.deal_key ORDER BY count(*) DESC, min(a.last_seen_day) NULLS FIRST LIMIT $2`,
    [day, limit],
  );
  return rows.map((r) => ({ dealKey: r.deal_key, storeId: r.store_id, category: r.category as Category, title: r.title }));
}

/** Copia el precio de hoy a las alertas activas que lo tengan. Devuelve cuántas se actualizaron. */
export async function refreshAlertPrices(day: string): Promise<number> {
  await ensureSchema();
  const { rowCount } = await db().query(
    `UPDATE price_alerts a SET last_price_cop = h.price_cop, last_seen_day = h.day
     FROM price_history h WHERE a.active AND h.deal_key = a.deal_key AND h.day = $1::date`,
    [day],
  );
  return rowCount ?? 0;
}

export interface DueAlert extends PriceAlert {
  email: string;
  name: string | null;
  price: number;
}

/** Alertas activas cuyo producto hoy está en la meta o por debajo. */
export async function dueAlerts(day: string): Promise<DueAlert[]> {
  await ensureSchema();
  const { rows } = await db().query<AlertRow & { email: string; name: string | null; price: number }>(
    `SELECT ${columns("a")}, u.email, u.name, h.price_cop AS price
     FROM price_alerts a
     JOIN users u ON u.id = a.user_id
     JOIN price_history h ON h.deal_key = a.deal_key AND h.day = $1::date
     WHERE a.active AND h.price_cop > 0 AND h.price_cop <= a.target_price_cop
     ORDER BY a.id`,
    [day],
  );
  return rows.map((r) => ({ ...toAlert(r), email: r.email, name: r.name, price: r.price }));
}

/** La alerta ya avisó: queda cumplida hasta que el usuario le ponga otra meta. */
export async function markNotified(id: number, price: number): Promise<void> {
  await db().query(
    "UPDATE price_alerts SET active = false, notified_at = now(), notified_price_cop = $2 WHERE id = $1 AND active",
    [id, price],
  );
}
