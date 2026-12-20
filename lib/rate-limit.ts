import { createHash } from "node:crypto";
import { db, ensureSchema, hasDatabase } from "./db";

/**
 * Límite de peticiones por ventana fija (p. ej. 30 búsquedas por minuto por persona). Protege a las tiendas
 * (y la factura de Vercel) de scripts que mandan búsquedas o cotizaciones al azar para saltarse la caché.
 *
 * Con Neon (`DATABASE_URL`) el conteo es compartido entre todas las funciones de Vercel. Sin base de datos se
 * cuenta en la memoria de cada instancia: frena un abuso evidente, pero no es exacto.
 * Si la base de datos falla, se deja pasar la petición: un límite caído no debe tumbar la búsqueda.
 */

export interface RateRule {
  /** Nombre del límite: "search", "variants", "quote", "alerts". */
  bucket: string;
  /** Peticiones permitidas por ventana. */
  limit: number;
  /** Duración de la ventana, en segundos. */
  windowSec: number;
}

export interface RateResult {
  ok: boolean;
  /** Segundos hasta que se reinicia la ventana. */
  retryAfter: number;
}

export const RULES = {
  search: { bucket: "search", limit: 30, windowSec: 60 },
  variants: { bucket: "variants", limit: 60, windowSec: 60 },
  quote: { bucket: "quote", limit: 20, windowSec: 60 },
  alerts: { bucket: "alerts", limit: 20, windowSec: 60 },
} as const satisfies Record<string, RateRule>;

/** Ventana fija en memoria. Exportada para los tests. */
export class MemoryLimiter {
  private hits = new Map<string, { start: number; count: number }>();

  constructor(private readonly maxKeys = 10_000) {}

  hit(key: string, rule: RateRule, now = Date.now()): RateResult {
    const windowMs = rule.windowSec * 1000;
    let entry = this.hits.get(key);
    if (!entry || now - entry.start >= windowMs) {
      if (!entry && this.hits.size >= this.maxKeys) this.sweep(now, windowMs);
      entry = { start: now, count: 0 };
      this.hits.set(key, entry);
    }
    entry.count++;
    return { ok: entry.count <= rule.limit, retryAfter: Math.max(1, Math.ceil((entry.start + windowMs - now) / 1000)) };
  }

  private sweep(now: number, windowMs: number) {
    for (const [k, v] of this.hits) if (now - v.start >= windowMs) this.hits.delete(k);
    // Si todo sigue vivo, se vacía: mejor olvidar conteos que crecer sin tope.
    if (this.hits.size >= this.maxKeys) this.hits.clear();
  }
}

const memory = new MemoryLimiter();

async function hitDatabase(key: string, rule: RateRule): Promise<RateResult> {
  await ensureSchema();
  const { rows } = await db().query<{ hits: number; retry: number }>(
    `INSERT INTO rate_limits (bucket, key, window_start, hits) VALUES ($1, $2, now(), 1)
     ON CONFLICT (bucket, key) DO UPDATE SET
       hits = CASE WHEN rate_limits.window_start <= now() - make_interval(secs => $3) THEN 1 ELSE rate_limits.hits + 1 END,
       window_start = CASE WHEN rate_limits.window_start <= now() - make_interval(secs => $3) THEN now() ELSE rate_limits.window_start END
     RETURNING hits, CEIL(EXTRACT(EPOCH FROM (window_start + make_interval(secs => $3) - now())))::int AS retry`,
    [rule.bucket, key, rule.windowSec],
  );
  const { hits, retry } = rows[0];
  return { ok: hits <= rule.limit, retryAfter: Math.max(1, retry) };
}

/** Cuenta una petición de `who` (IP o usuario) en `rule`. */
export async function rateLimit(rule: RateRule, who: string): Promise<RateResult> {
  // La IP no se guarda tal cual: solo un hash.
  const key = createHash("sha256").update(who).digest("hex").slice(0, 32);
  if (hasDatabase()) {
    try {
      return await hitDatabase(key, rule);
    } catch (err) {
      console.warn("[rate-limit] base de datos no disponible, se usa memoria:", err instanceof Error ? err.message : err);
    }
  }
  return memory.hit(`${rule.bucket}|${key}`, rule);
}

/** IP de quien hace la petición. En Vercel, `x-forwarded-for` lo pone la plataforma y el primero es el cliente. */
export function clientIp(headers: Headers): string {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconocida";
}

/** Respuesta 429 lista para devolver. No se cachea: la siguiente ventana debe llegar al servidor. */
export function tooManyRequests(result: RateResult): Response {
  return Response.json(
    { error: `Vas muy rápido. Espera ${result.retryAfter} s e intenta otra vez.` },
    { status: 429, headers: { "Retry-After": String(result.retryAfter), "Cache-Control": "no-store" } },
  );
}

/** Borra contadores viejos (lo llama el job diario). */
export async function pruneRateLimits(): Promise<number> {
  if (!hasDatabase()) return 0;
  await ensureSchema();
  const { rowCount } = await db().query("DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'");
  return rowCount ?? 0;
}
