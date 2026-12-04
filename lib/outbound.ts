import { STORES } from "./stores";
import { SUBSCRIPTIONS } from "./subscriptions";

/**
 * Enlaces de salida: todo clic hacia una tienda o servicio pasa por `/api/go`, que lo registra y redirige.
 * Es el único punto donde se arma la URL final, así que el día que haya un programa de afiliados
 * el código se agrega en `withAffiliate` y queda aplicado en todas las tarjetas.
 */

/** Desde qué parte de la interfaz salió el clic. */
export const CLICK_ORIGINS = ["tarjeta", "destacado", "oferta-sub", "plan", "lank"] as const;
export type ClickOrigin = (typeof CLICK_ORIGINS)[number];

export type DestinationKind = "tienda" | "suscripcion" | "lank";

export interface Destination {
  /** Id de la tienda (`lib/stores.ts`) o del servicio (`lib/subscriptions.ts`). */
  id: string;
  kind: DestinationKind;
}

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

/**
 * Hosts a los que se puede redirigir. Sale de las tiendas y servicios configurados: si no está aquí,
 * `/api/go` no redirige (así nadie usa el dominio de pilas. para mandar gente a un sitio cualquiera).
 */
const DESTINATIONS: ReadonlyMap<string, Destination> = (() => {
  const map = new Map<string, Destination>();
  for (const s of STORES) map.set(s.host.toLowerCase(), { id: s.id, kind: "tienda" });
  for (const s of SUBSCRIPTIONS) {
    const host = hostOf(s.url);
    if (!map.has(host)) map.set(host, { id: s.id, kind: "suscripcion" });
    if (s.lankUrl) map.set(hostOf(s.lankUrl), { id: "lank", kind: "lank" });
  }
  return map;
})();

/** La URL si es https y su host es de una tienda o servicio conocido; si no, `null`. */
export function parseOutbound(raw: string | null | undefined): { url: URL; destination: Destination } | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const destination = DESTINATIONS.get(url.hostname.toLowerCase());
  return destination ? { url, destination } : null;
}

/**
 * Agrega el código de afiliado de la tienda, si lo hay. Hoy pilas. no está afiliado a ninguna,
 * así que devuelve la URL tal cual. Cuando se active uno, se agrega aquí, p. ej.:
 *   if (destination.id === "mercadolibre") url.searchParams.set("ref", process.env.ML_AFFILIATE_ID!);
 * y se actualiza el aviso "no está afiliado" en `app/page.tsx` y `app/suscripciones/page.tsx`.
 */
export function withAffiliate(url: URL, _destination: Destination): URL {
  return new URL(url);
}

/**
 * `href` para un enlace de salida. Si la URL no es de un destino conocido, se enlaza directo
 * en vez de pasar por `/api/go` (que la rechazaría): mejor un clic sin contar que un enlace roto.
 */
export function outboundHref(url: string, from: ClickOrigin): string {
  if (!parseOutbound(url)) return url;
  return `/api/go?${new URLSearchParams({ u: url, from })}`;
}

export function parseOrigin(raw: string | null | undefined): ClickOrigin | null {
  return CLICK_ORIGINS.includes(raw as ClickOrigin) ? (raw as ClickOrigin) : null;
}
