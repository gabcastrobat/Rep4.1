import type { PoolClient } from "pg";
import type { Shipping } from "./checkout";
import { db, ensureSchema, transaction } from "./db";
import type { Quote } from "./pricing";
import type { WompiStatus, WompiTransaction } from "./wompi";

/**
 * Pedidos de "Pagar en pilas.": se crean PENDING antes de mandar al cliente a Wompi y cambian de estado con
 * el aviso de Wompi (`/api/wompi/events`) o cuando el cliente vuelve del checkout. Una vez APPROVED, alguien
 * de pilas. compra cada producto en su tienda y lo marca como comprado en `/admin/pedidos`.
 */

import type { Fulfillment } from "./order-status";
export type { Fulfillment };
export const FULFILLMENTS: Fulfillment[] = ["pendiente", "comprado", "enviado", "entregado", "cancelado"];

export interface OrderItem {
  storeId: string;
  productId: string;
  title: string;
  url: string;
  image?: string;
  variantId: string;
  variantTitle?: string;
  unitPrice: number;
  qty: number;
}

export interface Order {
  id: string;
  reference: string;
  userId: string;
  userEmail?: string;
  status: WompiStatus;
  subtotal: number;
  commissionRate: number;
  commission: number;
  total: number;
  shipping: Shipping;
  paymentMethod?: string;
  fulfillment: Fulfillment;
  createdAt: string;
  /** Cuándo aceptó los términos y qué versión (pedidos anteriores a la casilla: sin dato). */
  termsAcceptedAt?: string;
  termsVersion?: string;
  items: OrderItem[];
}

export async function createOrder(
  userId: string,
  reference: string,
  quote: Quote,
  shipping: Shipping,
  /** Versión de los términos que aceptó el cliente (`LEGAL_VERSION`). */
  termsVersion: string | null = null,
): Promise<string> {
  return transaction(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `INSERT INTO orders (reference, user_id, subtotal_cop, commission_rate, commission_cop, total_cop, shipping, terms_accepted_at, terms_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, CASE WHEN $8::text IS NULL THEN NULL ELSE now() END, $8) RETURNING id`,
      [reference, userId, quote.subtotal, quote.commissionRate, quote.commission, quote.total, JSON.stringify(shipping), termsVersion],
    );
    const orderId = rows[0].id;
    for (const l of quote.lines) {
      await c.query(
        `INSERT INTO order_items (order_id, store_id, product_id, title, url, image, variant_id, variant_title, unit_price_cop, qty)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [orderId, l.storeId, l.id, l.title, l.url, l.image ?? null, l.variantId, l.variantTitle, l.unitPrice, l.qty],
      );
    }
    return orderId;
  });
}

export type ApplyResult =
  | { ok: true; status: WompiStatus; changed: boolean; userId: string; productIds: string[] }
  | { ok: false; reason: "not_found" | "amount_mismatch" };

/** Estados finales: un aviso viejo o repetido no los cambia. */
const FINAL: WompiStatus[] = ["APPROVED", "DECLINED", "VOIDED", "ERROR"];

/**
 * Aplica el estado de una transacción de Wompi a su pedido. Solo si el monto cobrado es exactamente el total
 * del pedido, en pesos. Al aprobarse, saca esos productos del carrito guardado del cliente.
 */
export async function applyTransaction(tx: WompiTransaction): Promise<ApplyResult> {
  return transaction(async (c) => {
    const { rows } = await c.query<{ id: string; user_id: string; status: WompiStatus; total_cop: number; wompi_transaction_id: string | null }>(
      "SELECT id, user_id, status, total_cop, wompi_transaction_id FROM orders WHERE reference = $1 FOR UPDATE",
      [tx.reference],
    );
    const o = rows[0];
    if (!o) return { ok: false, reason: "not_found" };
    if (tx.currency !== "COP" || tx.amount_in_cents !== o.total_cop * 100) return { ok: false, reason: "amount_mismatch" };

    const productIds = await itemIds(c, o.id);
    const keep = FINAL.includes(o.status) && (o.status === "APPROVED" || o.wompi_transaction_id === tx.id);
    if (keep || o.status === tx.status) {
      return { ok: true, status: o.status, changed: false, userId: o.user_id, productIds };
    }
    await c.query(
      "UPDATE orders SET status = $2, wompi_transaction_id = $3, payment_method = $4, updated_at = now() WHERE id = $1",
      [o.id, tx.status, tx.id, tx.payment_method_type ?? null],
    );
    if (tx.status === "APPROVED") {
      await c.query(
        `UPDATE carts SET updated_at = now(), items = COALESCE(
           (SELECT jsonb_agg(e) FROM jsonb_array_elements(items) e WHERE NOT (e->>'id' = ANY($2::text[]))), '[]'::jsonb)
         WHERE user_id = $1`,
        [o.user_id, productIds],
      );
    }
    return { ok: true, status: tx.status, changed: true, userId: o.user_id, productIds };
  });
}

async function itemIds(c: PoolClient, orderId: string): Promise<string[]> {
  const { rows } = await c.query<{ product_id: string }>("SELECT DISTINCT product_id FROM order_items WHERE order_id = $1", [orderId]);
  return rows.map((r) => r.product_id);
}

interface OrderRow {
  id: string;
  reference: string;
  user_id: string;
  email?: string;
  status: WompiStatus;
  subtotal_cop: number;
  commission_rate: string;
  commission_cop: number;
  total_cop: number;
  shipping: Shipping;
  payment_method: string | null;
  fulfillment: Fulfillment;
  created_at: Date;
  terms_accepted_at: Date | null;
  terms_version: string | null;
}

interface ItemRow {
  order_id: string;
  store_id: string;
  product_id: string;
  title: string;
  url: string;
  image: string | null;
  variant_id: string;
  variant_title: string | null;
  unit_price_cop: number;
  qty: number;
}

async function withItems(rows: OrderRow[]): Promise<Order[]> {
  if (!rows.length) return [];
  const { rows: items } = await db().query<ItemRow>("SELECT * FROM order_items WHERE order_id = ANY($1::uuid[]) ORDER BY id", [
    rows.map((r) => r.id),
  ]);
  return rows.map((r) => ({
    id: r.id,
    reference: r.reference,
    userId: r.user_id,
    userEmail: r.email,
    status: r.status,
    subtotal: r.subtotal_cop,
    commissionRate: Number(r.commission_rate),
    commission: r.commission_cop,
    total: r.total_cop,
    shipping: r.shipping,
    paymentMethod: r.payment_method ?? undefined,
    fulfillment: r.fulfillment,
    createdAt: r.created_at.toISOString(),
    termsAcceptedAt: r.terms_accepted_at?.toISOString(),
    termsVersion: r.terms_version ?? undefined,
    items: items
      .filter((i) => i.order_id === r.id)
      .map((i) => ({
        storeId: i.store_id,
        productId: i.product_id,
        title: i.title,
        url: i.url,
        image: i.image ?? undefined,
        variantId: i.variant_id,
        variantTitle: i.variant_title ?? undefined,
        unitPrice: i.unit_price_cop,
        qty: i.qty,
      })),
  }));
}

export async function listOrders(userId: string, limit = 30): Promise<Order[]> {
  await ensureSchema();
  const { rows } = await db().query<OrderRow>("SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2", [userId, limit]);
  return withItems(rows);
}

/** Un pedido por referencia. Con `userId`, solo si es de ese usuario. */
export async function getOrder(reference: string, userId?: string): Promise<Order | null> {
  await ensureSchema();
  const { rows } = await db().query<OrderRow>(
    "SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.user_id WHERE o.reference = $1 AND ($2::uuid IS NULL OR o.user_id = $2::uuid)",
    [reference, userId ?? null],
  );
  return (await withItems(rows))[0] ?? null;
}

/** Panel: pedidos pagados primero los que falta comprar. */
export async function listAllOrders(opts: { onlyPaid?: boolean; limit?: number } = {}): Promise<Order[]> {
  await ensureSchema();
  const { rows } = await db().query<OrderRow>(
    `SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.user_id
     WHERE ($1::boolean IS NOT TRUE OR o.status = 'APPROVED')
     ORDER BY (o.status = 'APPROVED' AND o.fulfillment = 'pendiente') DESC, o.created_at DESC
     LIMIT $2`,
    [opts.onlyPaid ?? false, opts.limit ?? 100],
  );
  return withItems(rows);
}

/** Cambia el estado de compra/envío. `true` solo si de verdad cambió (así no se repite el correo al cliente). */
export async function setFulfillment(reference: string, fulfillment: Fulfillment): Promise<boolean> {
  await ensureSchema();
  const { rowCount } = await db().query(
    "UPDATE orders SET fulfillment = $2, updated_at = now() WHERE reference = $1 AND status = 'APPROVED' AND fulfillment <> $2",
    [reference, fulfillment],
  );
  return (rowCount ?? 0) > 0;
}
