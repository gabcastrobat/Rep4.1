import type { WompiStatus } from "./wompi";

/** Estado del pago de un pedido: el de Wompi, o EXPIRED si pasó un día sin que se pagara. */
export type PaymentStatus = WompiStatus | "EXPIRED";
export type Fulfillment = "pendiente" | "comprado" | "enviado" | "entregado" | "cancelado";

/** Textos de estado de un pedido (se usan en el servidor y en el navegador). */
export const PAYMENT_LABEL: Record<PaymentStatus, { label: string; tone: "ok" | "wait" | "bad" }> = {
  PENDING: { label: "Pago pendiente", tone: "wait" },
  APPROVED: { label: "Pagado", tone: "ok" },
  DECLINED: { label: "Pago rechazado", tone: "bad" },
  VOIDED: { label: "Pago anulado", tone: "bad" },
  ERROR: { label: "Error en el pago", tone: "bad" },
  EXPIRED: { label: "Sin pagar (vencido)", tone: "bad" },
};

export const FULFILLMENT_LABEL: Record<Fulfillment, string> = {
  pendiente: "Por comprar en la tienda",
  comprado: "Comprado en la tienda",
  enviado: "En camino",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const TONE_CLASS = {
  ok: "bg-lime text-[#12150f]",
  wait: "bg-warn/15 text-warn",
  bad: "bg-hot/15 text-hot",
} as const;
