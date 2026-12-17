import { unstable_cache } from "next/cache";
import { db, ensureSchema, hasDatabase } from "./db";

export interface FxQuote {
  /** Pesos colombianos por 1 USD. */
  usdCop: number;
  source: "TRM (Superfinanciera)" | "ExchangeRate-API" | "Última TRM guardada" | "Respaldo";
  date: string;
}

const FALLBACK_USD_COP = 4000;

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Tasa en vivo: TRM oficial del día (datos.gov.co) o, si falla, tasa de mercado. `null` si fallan las dos. */
async function fetchLiveUsdCop(): Promise<FxQuote | null> {
  try {
    const rows = (await fetchJson(
      "https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=1&$order=vigenciadesde%20DESC",
    )) as { valor: string; vigenciadesde: string }[];
    const v = Number(rows?.[0]?.valor);
    if (v > 0) return { usdCop: v, source: "TRM (Superfinanciera)", date: rows[0].vigenciadesde.slice(0, 10) };
  } catch {
    /* sigue con el siguiente proveedor */
  }
  try {
    const data = (await fetchJson("https://open.er-api.com/v6/latest/USD")) as {
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    const v = data.rates?.COP;
    if (v && v > 0) return { usdCop: v, source: "ExchangeRate-API", date: new Date().toISOString().slice(0, 10) };
  } catch {
    /* respaldo */
  }
  return null;
}

/** Guarda la tasa del día en Neon (si hay base): es el respaldo para cuando fallen los proveedores. */
export async function saveFxRate(q: FxQuote): Promise<void> {
  if (!hasDatabase()) return;
  await ensureSchema();
  await db().query(
    `INSERT INTO fx_rates (day, usd_cop, source) VALUES ($1::date, $2, $3)
     ON CONFLICT (day) DO UPDATE SET usd_cop = EXCLUDED.usd_cop, source = EXCLUDED.source, saved_at = now()`,
    [q.date, q.usdCop, q.source],
  );
}

/** La última tasa buena guardada, o `null`. */
export async function lastSavedFxRate(): Promise<FxQuote | null> {
  if (!hasDatabase()) return null;
  await ensureSchema();
  const { rows } = await db().query<{ usd_cop: string; day: string }>(
    "SELECT usd_cop, to_char(day, 'YYYY-MM-DD') AS day FROM fx_rates ORDER BY day DESC LIMIT 1",
  );
  const v = Number(rows[0]?.usd_cop);
  return v > 0 ? { usdCop: v, source: "Última TRM guardada", date: rows[0].day } : null;
}

/**
 * TRM del día. Si los dos proveedores fallan: la última tasa buena guardada en Neon y, sin base o sin historial,
 * un respaldo fijo. Una falla de la base nunca tumba la página: se sigue con lo que haya.
 */
export async function loadUsdCop(
  live: () => Promise<FxQuote | null> = fetchLiveUsdCop,
): Promise<FxQuote> {
  const quote = await live();
  if (quote) {
    await saveFxRate(quote).catch((err) => console.warn("[fx] no se pudo guardar la TRM:", err instanceof Error ? err.message : err));
    return quote;
  }
  const saved = await lastSavedFxRate().catch(() => null);
  if (saved) {
    console.warn(`[fx] proveedores caídos: se usa la TRM guardada del ${saved.date}`);
    return saved;
  }
  console.warn("[fx] proveedores caídos y sin TRM guardada: se usa el respaldo fijo");
  return { usdCop: FALLBACK_USD_COP, source: "Respaldo", date: new Date().toISOString().slice(0, 10) };
}

export const getUsdCop = unstable_cache(() => loadUsdCop(), ["fx-usd-cop-v2"], {
  revalidate: 60 * 60 * 6,
  tags: ["fx"],
});
