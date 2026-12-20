import type { Order } from "./orders";

/**
 * Margen real de un pedido de "Pagar en pilas.":
 *   margen = total cobrado − lo que se pagó en las tiendas − comisión de la pasarela
 *
 * La comisión de la pasarela (Wompi) se configura con PAYMENT_FEE_RATE (p. ej. 0.0265) y PAYMENT_FEE_FIXED_COP
 * (p. ej. 700), con lo que diga tu contrato con Wompi. Sin ellas se asume 0 y el panel lo advierte.
 */

export interface PaymentFee {
  rate: number;
  fixed: number;
  configured: boolean;
}

export function paymentFee(env: Record<string, string | undefined> = process.env): PaymentFee {
  const rate = Number(env.PAYMENT_FEE_RATE);
  const fixed = Number(env.PAYMENT_FEE_FIXED_COP);
  const okRate = Number.isFinite(rate) && rate >= 0 && rate < 0.2;
  const okFixed = Number.isFinite(fixed) && fixed >= 0;
  return {
    rate: okRate ? rate : 0,
    fixed: okFixed ? Math.round(fixed) : 0,
    configured: (env.PAYMENT_FEE_RATE !== undefined && okRate) || (env.PAYMENT_FEE_FIXED_COP !== undefined && okFixed),
  };
}

export interface OrderMargin {
  /** Suma de lo pagado en las tiendas, o `null` si falta el costo de algún producto. */
  cost: number | null;
  /** Comisión estimada de la pasarela. */
  fee: number;
  /** Total − costo − pasarela; `null` mientras falte algún costo. */
  margin: number | null;
  /** Productos sin costo registrado. */
  missing: number;
  /** Lo que se esperaba ganar: la comisión de pilas. menos la pasarela. */
  expected: number;
}

export function orderMargin(order: Pick<Order, "total" | "commission" | "items">, fee: PaymentFee): OrderMargin {
  const missing = order.items.filter((i) => i.purchaseCost === undefined).length;
  const cost = missing ? null : order.items.reduce((n, i) => n + (i.purchaseCost ?? 0), 0);
  const gatewayFee = Math.round(order.total * fee.rate) + fee.fixed;
  return {
    cost,
    fee: gatewayFee,
    margin: cost === null ? null : order.total - cost - gatewayFee,
    missing,
    expected: order.commission - gatewayFee,
  };
}

export interface MarginSummary {
  /** Pedidos pagados (sin cancelados) con todos los costos registrados. */
  complete: number;
  /** Pedidos pagados que aún tienen productos sin costo. */
  pending: number;
  /** Margen real sumado de los pedidos completos. */
  margin: number;
  /** Lo que se esperaba ganar en esos mismos pedidos: la diferencia es lo que se ganó o perdió por cambios de precio. */
  expected: number;
}

export function summarizeMargins(orders: Pick<Order, "status" | "fulfillment" | "total" | "commission" | "items">[], fee: PaymentFee): MarginSummary {
  const s: MarginSummary = { complete: 0, pending: 0, margin: 0, expected: 0 };
  for (const o of orders) {
    if (o.status !== "APPROVED" || o.fulfillment === "cancelado") continue;
    const m = orderMargin(o, fee);
    if (m.margin === null) {
      s.pending++;
      continue;
    }
    s.complete++;
    s.margin += m.margin;
    s.expected += m.expected;
  }
  return s;
}

/** "$ 120.000" o "120000" o "120.000" → 120000. Vacío → null. Lo que no es un número → NaN. */
export function parseCop(raw: string): number | null {
  const t = raw.replace(/[\s$]/g, "").replace(/\./g, "").replace(/,\d{1,2}$/, "");
  if (!t) return null;
  return /^\d{1,10}$/.test(t) ? Number(t) : NaN;
}
