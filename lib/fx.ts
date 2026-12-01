import { unstable_cache } from "next/cache";

export interface FxQuote {
  /** Pesos colombianos por 1 USD. */
  usdCop: number;
  source: "TRM (Superfinanciera)" | "ExchangeRate-API" | "Respaldo";
  date: string;
}

const FALLBACK_USD_COP = 4000;

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** TRM oficial del día (datos.gov.co); si falla, tasa de mercado; si falla, un respaldo fijo. */
async function loadUsdCop(): Promise<FxQuote> {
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
  return { usdCop: FALLBACK_USD_COP, source: "Respaldo", date: new Date().toISOString().slice(0, 10) };
}

export const getUsdCop = unstable_cache(loadUsdCop, ["fx-usd-cop-v1"], {
  revalidate: 60 * 60 * 6,
  tags: ["fx"],
});
