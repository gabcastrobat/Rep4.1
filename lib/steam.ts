import { buildGameDeal, decodeHtml, GAME_UA } from "./games";
import type { StoreConfig } from "./stores";
import type { Deal } from "./types";

export interface SteamRow {
  appid: string;
  title: string;
  url: string;
  image?: string;
  /** Precio actual en COP. */
  final: number;
  /** Precio normal en COP. */
  original: number;
  discount: number;
}

/** "COL$ 199.000,00" → 199000 */
export function parseColPrice(text: string): number {
  const clean = text.replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(clean);
  return Number.isFinite(n) ? n : 0;
}

/**
 * La búsqueda de Steam devuelve HTML dentro de JSON. Cada resultado es un <a class="search_result_row">
 * con el appid, el precio final en centavos (data-price-final) y el descuento (data-discount).
 */
export function parseSteamResults(html: string): SteamRow[] {
  const rows: SteamRow[] = [];
  for (const chunk of html.split(/<a href="/).slice(1)) {
    if (!chunk.includes("search_result_row")) continue;
    const appid = chunk.match(/data-ds-appid="(\d+)"/)?.[1];
    const cents = chunk.match(/data-price-final="(\d+)"/)?.[1];
    if (!appid || cents === undefined) continue; // paquetes o juegos sin precio (aún no salen)

    const final = Number(cents) / 100;
    const discount = Number(chunk.match(/data-discount="(\d+)"/)?.[1] ?? 0);
    const originalText = chunk.match(/discount_original_price">([^<]+)</)?.[1];
    const original = originalText ? parseColPrice(originalText) : final;

    rows.push({
      appid,
      title: decodeHtml(chunk.match(/<span class="title">([\s\S]*?)<\/span>/)?.[1] ?? ""),
      url: chunk.slice(0, chunk.indexOf('"')).split("?")[0],
      image: chunk.match(/<img src="([^"]+)"/)?.[1],
      final,
      original: Math.max(original, final),
      discount,
    });
  }
  return rows.filter((r) => r.title);
}

export async function fetchSteam(opts: { term?: string; specials?: boolean; count: number }): Promise<SteamRow[]> {
  const params = [
    opts.term ? `term=${encodeURIComponent(opts.term)}` : "",
    opts.specials ? "specials=1" : "",
    "cc=co",
    "l=spanish",
    "infinite=1",
    "start=0",
    `count=${Math.min(opts.count, 100)}`,
    "category1=998", // solo juegos
  ].filter(Boolean);
  const res = await fetch(`https://store.steampowered.com/search/results/?${params.join("&")}`, {
    headers: { accept: "application/json", "user-agent": GAME_UA },
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { results_html?: string };
  if (typeof data.results_html !== "string") throw new Error("Respuesta inesperada");
  return parseSteamResults(data.results_html);
}

export function steamRowToDeal(row: SteamRow, store: StoreConfig): Deal {
  return buildGameDeal({
    store,
    id: row.appid,
    title: row.title,
    platforms: "PC",
    url: row.url,
    image: row.image,
    final: row.final,
    original: row.original,
    currency: "COP",
    fxToCop: 1,
  });
}
