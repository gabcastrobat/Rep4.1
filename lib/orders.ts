import type { PoolClient } from "pg";
import type { Shipping } from "./checkout";
import { db, ensureSchema, transaction } from "./db";
import type { Quote } from "./pricing";
import type { PaymentStatus } from "./order-status";
import type { WompiStatus, WompiTransaction } from "./wompi";

/**
 * Pedidos de "Pagar en pilas.": se crean PENDING antes de mandar al cliente a Wompi y cambian de estado con
 * el aviso de Wompi (`/api/wompi/events`) o cuando el cliente vuelve del checkout. Una vez APPROVED, alguien
 * de pilas. compra cada producto en su tienda y lo marca como comprado en `/admin/pedidos`.
 * Un pedido que pasa un día sin pagarse queda EXPIRED (el job diario); si después llega un pago aprobado, igual se aplica.
 */

import type { Fulfillment } from "./order-status";
export type { Fulfillment };
export const FULFILLMENTS: Fulfillment[] = ["pendiente", "comprado", "enviado", "entregado", "cancelado"];

export interface OrderItem {
  /** Id de la fila en order_items: para guardar el costo real desde el panel. */
  id: number;
  storeId: string;
  productId: string;
  title: string;
  url: string;
  image?: string;
  variantId: string;
  variantTitle?: string;
  unitPrice: number;
  qty: number;
  /** Lo que de verdad se pagó en la tienda por esta línea (todas las unidades), en COP. */
  purchaseCost?: number;
  /** Número de pedido en la tienda. */
  storeOrderRef?: string;
  purchasedAt?: string;
}

export interface Order {
  id: string;
  reference: string;
  userId: string;
  userEmail?: string;
  status: PaymentStatus;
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
  | { ok: true; status: PaymentStatus; changed: boolean; userId: string; productIds: string[] }
  | { ok: false; reason: "not_found" | "amount_mismatch" };

/** Estados finales: un aviso viejo o repetido no los cambia. */
const FINAL: WompiStatus[] = ["APPROVED", "DECLINED", "VOIDED", "ERROR"];

/**
 * Aplica el estado de una transacción de Wompi a su pedido. Solo si el monto cobrado es exactamente el total
 * del pedido, en pesos. Al aprobarse, saca esos productos del carrito guardado del cliente.
 */
export async function applyTransaction(tx: WompiTransaction): Promise<ApplyResult> {
  return transaction(async (c) => {
    const { rows } = await c.query<{ id: string; user_id: string; status: PaymentStatus; total_cop: number; wompi_transaction_id: string | null }>(
      "SELECT id, user_id, status, total_cop, wompi_transaction_id FROM orders WHERE reference = $1 FOR UPDATE",
      [tx.reference],
    );
    const o = rows[0];
    if (!o) return { ok: false, reason: "not_found" };
    if (tx.currency !== "COP" || tx.amount_in_cents !== o.total_cop * 100) return { ok: false, reason: "amount_mismatch" };

    const productIds = await itemIds(c, o.id);
    const keep =
      (FINAL.includes(o.status as WompiStatus) && (o.status === "APPROVED" || o.wompi_transaction_id === tx.id)) ||
      // Un pedido vencido solo cambia con un resultado final (p. ej. un pago aprobado que llegó tarde).
      (o.status === "EXPIRED" && tx.status === "PENDING");
    if (keep || o.status === tx.status) {
      // Se guarda el id de la transacción aunque siga pendiente: con él, el job diario la puede consultar en Wompi.
      if (!keep && !o.wompi_transaction_id) {
        await c.query("UPDATE orders SET wompi_transaction_id = $2, updated_at = now() WHERE id = $1", [o.id, tx.id]);
      }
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
  status: PaymentStatus;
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
  /** bigserial: `pg` lo entrega como texto. */
  id: string;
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
  purchase_cost_cop: number | null;
  store_order_ref: string | null;
  purchased_at: Date | null;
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
        id: Number(i.id),
        storeId: i.store_id,
        productId: i.product_id,
        title: i.title,
        url: i.url,
        image: i.image ?? undefined,
        variantId: i.variant_id,
        variantTitle: i.variant_title ?? undefined,
        unitPrice: i.unit_price_cop,
        qty: i.qty,
        purchaseCost: i.purchase_cost_cop ?? undefined,
        storeOrderRef: i.store_order_ref ?? undefined,
        purchasedAt: i.purchased_at?.toISOString(),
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

/**
 * Guarda lo que se pagó en la tienda por un producto y su número de pedido allá. Solo en pedidos pagados.
 * `null` borra el dato (para corregir un error).
 */
export async function setItemPurchase(itemId: number, cost: number | null, storeOrderRef: string | null): Promise<boolean> {
  await ensureSchema();
  const { rowCount } = await db().query(
    `UPDATE order_items i SET purchase_cost_cop = $2, store_order_ref = $3,
       purchased_at = CASE WHEN $2::integer IS NULL THEN NULL ELSE COALESCE(i.purchased_at, now()) END
     FROM orders o WHERE i.id = $1 AND o.id = i.order_id AND o.status = 'APPROVED'`,
    [itemId, cost, storeOrderRef],
  );
  return (rowCount ?? 0) > 0;
}

export interface ReconcileResult {
  /** Pedidos pendientes consultados en Wompi. */
  checked: number;
  /** Referencias que quedaron pagadas en esta pasada (para mandar el correo). */
  approved: string[];
  /** Pedidos que cambiaron de estado por la consulta. */
  updated: number;
  /** Pedidos que pasaron a EXPIRED. */
  expired: number;
}

export type TransactionFetcher = (id: string) => Promise<WompiTransaction | null>;

/**
 * Job diario de pedidos pendientes:
 * 1. Con la llave privada de Wompi, consulta cada pedido PENDING que ya tenga transacción y le aplica el estado real
 *    (por si el aviso de Wompi nunca llegó).
 * 2. Los que llevan más de `expireAfterHours` sin pagarse quedan EXPIRED, salvo los que Wompi aún da por pendientes
 *    (un PSE o una transferencia pueden tardar): ahí manda Wompi.
 */
export async function reconcilePendingOrders(
  fetchTx: TransactionFetcher | null,
  { minAgeMinutes = 15, expireAfterHours = 24, limit = 50 } = {},
): Promise<ReconcileResult> {
  await ensureSchema();
  const result: ReconcileResult = { checked: 0, approved: [], updated: 0, expired: 0 };
  const stillPending: string[] = [];

  if (fetchTx) {
    const { rows } = await db().query<{ id: string; reference: string; wompi_transaction_id: string }>(
      `SELECT id, reference, wompi_transaction_id FROM orders
       WHERE status = 'PENDING' AND wompi_transaction_id IS NOT NULL AND created_at < now() - make_interval(mins => $1)
       ORDER BY created_at LIMIT $2`,
      [minAgeMinutes, limit],
    );
    for (const o of rows) {
      const tx = await fetchTx(o.wompi_transaction_id).catch(() => null);
      if (!tx || tx.reference !== o.reference) continue;
      result.checked++;
      if (tx.status === "PENDING") {
        stillPending.push(o.id);
        continue;
      }
      const applied = await applyTransaction(tx);
      if (applied.ok && applied.changed) {
        result.updated++;
        if (applied.status === "APPROVED") result.approved.push(o.reference);
      }
    }
  }

  const { rowCount } = await db().query(
    `UPDATE orders SET status = 'EXPIRED', updated_at = now()
     WHERE status = 'PENDING' AND created_at < now() - make_interval(hours => $1) AND NOT (id = ANY($2::uuid[]))`,
    [expireAfterHours, stillPending],
  );
  result.expired = rowCount ?? 0;
  return result;
}
