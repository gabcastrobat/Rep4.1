import { track } from "@vercel/analytics/server";
import type { ClickOrigin, Destination } from "./outbound";

export interface ClickEvent {
  destination: Destination;
  from: ClickOrigin | null;
  /** Si el enlace salió con código de afiliado. */
  affiliate: boolean;
}

/**
 * Registra un clic de salida de dos formas:
 * - Una línea JSON en los logs (`"evento":"clic_salida"`), que se ve en Vercel → Logs en cualquier plan.
 * - Un evento personalizado de Vercel Web Analytics. Vercel solo los guarda en planes Pro y Enterprise;
 *   en Hobby la llamada no hace nada visible, por eso existe también la línea de log.
 * Nunca lanza: un fallo de analítica no puede dejar al usuario sin llegar a la tienda.
 */
export async function recordClick({ destination, from, affiliate }: ClickEvent, headers: Headers): Promise<void> {
  const origen = from ?? "desconocido";
  console.log(
    JSON.stringify({ evento: "clic_salida", destino: destination.id, tipo: destination.kind, origen, afiliado: affiliate }),
  );
  try {
    // Pro permite 2 propiedades por evento: destino y origen. El tipo se deduce del destino.
    await track("clic_salida", { destino: destination.id, origen }, { headers });
  } catch (err) {
    console.error("No se pudo enviar el clic a Vercel Analytics", err);
  }
}
