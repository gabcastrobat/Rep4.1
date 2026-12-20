import { dueAlerts, markNotified, refreshAlertPrices, unseenWatchedDeals, type WatchedDeal } from "./alerts";
import { hasDatabase } from "./db";
import { searchStore, titleQuery } from "./deals";
import { emailConfigured, healthAlertEmail, notifyOrderPaid, priceAlertEmail, sendEmail } from "./email";
import { ALERT_AFTER_DAYS, bogotaDay, failingStores, recentHealth, saveSourceHealth, type FailingStore } from "./health";
import { reconcilePendingOrders, type ReconcileResult } from "./orders";
import { priceKey, pruneHistory, recordPrices } from "./price-history";
import { pruneRateLimits } from "./rate-limit";
import { STORES } from "./stores";
import type { Deal, SourceStatus } from "./types";
import { fetchTransaction, wompiConfig } from "./wompi";

/**
 * Tareas de operación del job diario (`/api/cron/refresh`), aparte de armar la vitrina. Cada una corre aunque otra
 * falle: un error queda en el resultado y en el log, sin tumbar las demás.
 */

export interface PendingOpsResult extends ReconcileResult {
  /** `false` si no hay WOMPI_PRIVATE_KEY: solo se vencen pedidos, sin consultar Wompi. */
  queriedWompi: boolean;
}

/** Revisa los pedidos pendientes en Wompi y vence los viejos. Manda el correo de los que resultaron pagados. */
export async function runPendingOrders(): Promise<PendingOpsResult | null> {
  if (!hasDatabase()) return null;
  const wompi = wompiConfig();
  const fetcher = wompi?.privateKey ? (id: string) => fetchTransaction(wompi, id) : null;
  // Pocas por pasada: cada consulta puede tardar hasta 8 s y el job tiene 60 s en total.
  const result = await reconcilePendingOrders(fetcher, { limit: 20 });
  await Promise.all(result.approved.map((ref) => notifyOrderPaid(ref).catch(() => {})));
  return { ...result, queriedWompi: !!fetcher };
}

/** Si la vitrina no se pudo armar, todas las tiendas cuentan como caídas ese día. */
export function allStoresFailed(message: string): SourceStatus[] {
  return STORES.map((s) => ({ storeId: s.id, storeName: s.name, ok: false, count: 0, error: message }));
}

/** Guarda la salud del día y avisa a los admins las tiendas que llevan días fallando. */
export async function runSourceHealth(sources: SourceStatus[], day = bogotaDay()): Promise<{ saved: number; failing: FailingStore[]; alerted: boolean } | null> {
  if (!hasDatabase()) return null;
  await saveSourceHealth(day, sources);
  const failing = failingStores(await recentHealth(ALERT_AFTER_DAYS, day), day);
  const msg = healthAlertEmail(failing, day, ALERT_AFTER_DAYS);
  const alerted = msg ? await sendEmail(msg) : false;
  return { saved: sources.length, failing, alerted };
}

/** Limpia el límite de peticiones viejo y el historial de precios de hace más de medio año. */
export async function runPrune(): Promise<{ rateLimits: number; priceHistory: number }> {
  const [rateLimits, priceHistory] = await Promise.all([pruneRateLimits(), pruneHistory()]);
  return { rateLimits, priceHistory };
}

export interface PriceAlertsResult {
  /** Productos vigilados que nadie vio hoy y se buscaron en su tienda. */
  looked: number;
  /** De esos, cuántos aparecieron con el mismo id. */
  found: number;
  /** Alertas con precio de hoy. */
  refreshed: number;
  /** Alertas que llegaron a la meta. */
  due: number;
  /** Correos mandados (sin RESEND_API_KEY no se manda nada y las alertas siguen activas). */
  notified: number;
}

export interface PriceAlertsOptions {
  /** Cómo buscar un producto en su tienda (en los tests, una función falsa). */
  lookup?: (w: WatchedDeal) => Promise<Deal[]>;
  /** Máximo de productos a buscar por pasada. */
  maxLookups?: number;
  /** Después de este tiempo no se empiezan búsquedas nuevas: el job tiene 60 s en total. */
  budgetMs?: number;
}

const defaultLookup = (w: WatchedDeal) => searchStore(w.storeId, titleQuery(w.title), w.category);

/**
 * Alertas de precio, después de guardar los precios de la vitrina:
 * 1. Los productos vigilados que hoy nadie vio se buscan por nombre en su tienda (pocos y con tiempo límite).
 * 2. Cada alerta toma el precio de hoy.
 * 3. Las que llegaron a la meta mandan su correo y quedan cumplidas.
 */
export async function runPriceAlerts(day = bogotaDay(), opts: PriceAlertsOptions = {}): Promise<PriceAlertsResult | null> {
  if (!hasDatabase()) return null;
  const { lookup = defaultLookup, maxLookups = 12, budgetMs = 20_000 } = opts;
  const deadline = Date.now() + budgetMs;

  const watched = await unseenWatchedDeals(day, maxLookups);
  let looked = 0;
  let found = 0;
  let next = 0;
  const worker = async () => {
    while (next < watched.length && Date.now() < deadline) {
      const w = watched[next++];
      looked++;
      try {
        const match = (await lookup(w)).filter((d) => priceKey(d) === w.dealKey);
        if (match.length) {
          found++;
          await recordPrices(match, day);
        }
      } catch (err) {
        console.warn(`[alertas] no se pudo buscar ${w.dealKey}:`, err instanceof Error ? err.message : err);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, watched.length) }, worker));

  const refreshed = await refreshAlertPrices(day);
  const due = await dueAlerts(day);
  let notified = 0;
  if (emailConfigured()) {
    for (const alert of due) {
      const msg = priceAlertEmail(alert, day);
      if (msg && (await sendEmail(msg))) {
        await markNotified(alert.id, alert.price);
        notified++;
      }
    }
  }
  return { looked, found, refreshed, due: due.length, notified };
}
