import { hasDatabase } from "./db";
import { healthAlertEmail, notifyOrderPaid, sendEmail } from "./email";
import { ALERT_AFTER_DAYS, bogotaDay, failingStores, recentHealth, saveSourceHealth, type FailingStore } from "./health";
import { reconcilePendingOrders, type ReconcileResult } from "./orders";
import { pruneRateLimits } from "./rate-limit";
import { STORES } from "./stores";
import type { SourceStatus } from "./types";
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

export async function runPrune(): Promise<number> {
  return pruneRateLimits();
}
