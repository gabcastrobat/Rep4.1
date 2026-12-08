/**
 * Cómo se arma lo que paga el cliente en pilas.:
 *   subtotal  = suma de los productos al precio de la tienda en ese momento (con IVA, como lo publica)
 *   comisión  = subtotal × COMMISSION_RATE (3 % por defecto), redondeada al peso
 *   total     = subtotal + comisión
 *
 * La comisión es lo que gana pilas. por encontrar la oferta y hacer la compra a nombre del cliente.
 * Este módulo también se usa en el navegador (para mostrar el desglose): no lee variables de entorno.
 */

export const DEFAULT_COMMISSION_RATE = 0.03;
/** Tope de seguridad: una comisión mal configurada nunca pasa del 20 %. */
export const MAX_COMMISSION_RATE = 0.2;

export function parseCommissionRate(raw: string | undefined): number {
  const n = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_COMMISSION_RATE;
  return Math.min(n, MAX_COMMISSION_RATE);
}

export interface QuoteLine {
  /** Id del Deal en el carrito: `tienda:producto`. */
  id: string;
  storeId: string;
  storeName: string;
  title: string;
  url: string;
  image?: string;
  variantId: string;
  variantTitle: string;
  /** Precio unitario en vivo, COP con IVA. */
  unitPrice: number;
  qty: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  commissionRate: number;
  commission: number;
  total: number;
}

export function summarize(lines: QuoteLine[], commissionRate: number): Quote {
  const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.qty, 0);
  const commission = Math.round(subtotal * commissionRate);
  return { lines, subtotal, commissionRate, commission, total: subtotal + commission };
}

export function formatRate(rate: number): string {
  return `${(rate * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} %`;
}
