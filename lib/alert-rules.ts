/** Reglas de las alertas de precio que también usa el navegador (sin base de datos ni variables de entorno). */

/** Alertas activas por usuario. */
export const MAX_ALERTS = 30;

/** Meta sugerida: `pct` menos (10 % por defecto), redondeada hacia abajo a miles (a cientos si es barato). */
export function suggestedTarget(price: number, pct = 0.1): number {
  const step = price >= 20_000 ? 1_000 : 100;
  return Math.max(step, Math.floor((price * (1 - pct)) / step) * step);
}

/** Convierte "$ 2.500.000", "2500000" o un número entero en pesos; `NaN` si no es un precio. */
export function parsePrice(raw: unknown): number {
  if (typeof raw === "number") return Number.isInteger(raw) ? raw : NaN;
  if (typeof raw !== "string") return NaN;
  const digits = raw.replace(/[\s\u00a0$.]/g, "").replace(/,00$/, "");
  return /^\d{1,10}$/.test(digits) ? Number(digits) : NaN;
}
