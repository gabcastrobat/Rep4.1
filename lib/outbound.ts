import { STORES } from "./stores";
import { SUBSCRIPTIONS } from "./subscriptions";

/**
 * Enlaces de salida: todo clic hacia una tienda o servicio pasa por `/api/go`, que lo registra y redirige.
 * Es el único punto donde se arma la URL final: los programas de afiliados (`lib/affiliates.ts`) se
 * aplican ahí y quedan activos en todas las tarjetas.
 *
 * Este módulo también se usa en el navegador: no lee variables de entorno.
 */

/** Desde qué parte de la interfaz salió el clic. */
export const CLICK_ORIGINS = ["tarjeta", "destacado", "oferta-sub", "plan", "lank", "carrito", "alerta"] as const;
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
 * `href` para un enlace de salida. Si la URL no es de un destino conocido, se enlaza directo
 * en vez de pasar por `/api/go` (que la rechazaría): mejor un clic sin contar que un enlace roto.
 */
export function outboundHref(url: string, from: ClickOrigin): string {
  if (!parseOutbound(url)) return url;
  return `/api/go?${new URLSearchParams({ u: url, from })}`;
}

/** Si el enlace va a una tienda o servicio con programa de afiliados activo. */
export function isAffiliateUrl(url: string, affiliateIds: readonly string[]): boolean {
  const id = parseOutbound(url)?.destination.id;
  return id !== undefined && affiliateIds.includes(id);
}

/** `rel` de un enlace de salida: los de afiliado se marcan `sponsored`, como piden los buscadores. */
export function outboundRel(url: string, affiliateIds: readonly string[]): string {
  return isAffiliateUrl(url, affiliateIds) ? "noopener noreferrer nofollow sponsored" : "noopener noreferrer nofollow";
}

export function parseOrigin(raw: string | null | undefined): ClickOrigin | null {
  return CLICK_ORIGINS.includes(raw as ClickOrigin) ? (raw as ClickOrigin) : null;
}
