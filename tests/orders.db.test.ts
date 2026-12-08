import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Pedidos contra un Postgres de verdad. Solo corre con TEST_DATABASE_URL (una base desechable: la vacía).
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5433/pilas npx vitest run tests/orders.db.test.ts
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("pedidos en la base de datos", () => {
  type Db = typeof import("@/lib/db");
  type Orders = typeof import("@/lib/orders");
  type Users = typeof import("@/lib/users");
  let db: Db, orders: Orders, users: Users;
  let userId = "";

  const quote = {
    lines: [
      { id: "gef:1", storeId: "gef", storeName: "Gef", title: "Jean", url: "https://www.gef.co/products/jean", variantId: "11", variantTitle: "32", unitPrice: 42_990, qty: 2 },
      { id: "studiof:9", storeId: "studiof", storeName: "Studio F", title: "Blusa", url: "https://www.studiof.com.co/blusa/p", variantId: "301", variantTitle: "M", unitPrice: 89_900, qty: 1 },
    ],
    subtotal: 175_880,
    commissionRate: 0.03,
    commission: 5_276,
    total: 181_156,
  };
  const shipping = { fullName: "Ana Gómez", legalId: "1020304050", phone: "3001234567", address: "Calle 10 # 20-30", city: "Medellín", region: "Antioquia", notes: "" };
  const tx = (over: Partial<import("@/lib/wompi").WompiTransaction> = {}) => ({
    id: "tx-1",
    reference: "PIL-TEST-1",
    status: "APPROVED" as const,
    amount_in_cents: 18_115_600,
    currency: "COP",
    payment_method_type: "CARD",
    ...over,
  });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = await import("@/lib/db");
    orders = await import("@/lib/orders");
    users = await import("@/lib/users");
    await db.db().query("DROP TABLE IF EXISTS order_items, orders, carts, users CASCADE");
    // Dos arranques a la vez no chocan al crear el esquema.
    await Promise.all([db.ensureSchema(), db.ensureSchema()]);
    userId = await users.upsertGoogleUser({ sub: "g-1", email: "Ana@Example.com", name: "Ana", image: null });
  });

  afterAll(async () => {
    await db?.db().end();
  });

  it("el mismo usuario de Google no se duplica", async () => {
    expect(await users.upsertGoogleUser({ sub: "g-1", email: "ana@example.com", name: "Ana G", image: null })).toBe(userId);
  });

  it("guarda y lee el carrito de la cuenta", async () => {
    const item = { id: "gef:1", storeId: "gef", storeName: "Gef", title: "Jean", brand: "Gef", url: quote.lines[0].url, price: 42_990, qty: 2, variantId: "11", addedAt: 1 };
    const other = { ...item, id: "gef:2", title: "Camisa" };
    await users.saveCart(userId, [item, other]);
    expect((await users.loadCart(userId)).map((x) => x.id)).toEqual(["gef:1", "gef:2"]);
  });

  it("crea el pedido pendiente con sus productos", async () => {
    await orders.createOrder(userId, "PIL-TEST-1", quote, shipping);
    const o = await orders.getOrder("PIL-TEST-1", userId);
    expect(o).toMatchObject({ status: "PENDING", total: 181_156, commission: 5_276, commissionRate: 0.03, fulfillment: "pendiente", userEmail: "ana@example.com" });
    expect(o?.items.map((i) => [i.productId, i.variantId, i.qty])).toEqual([
      ["gef:1", "11", 2],
      ["studiof:9", "301", 1],
    ]);
    // Otro usuario no lo ve.
    const otro = await users.upsertGoogleUser({ sub: "g-2", email: "otro@example.com", name: null, image: null });
    expect(await orders.getOrder("PIL-TEST-1", otro)).toBeNull();
  });

  it("no acepta un pago por otro monto ni a una referencia que no existe", async () => {
    expect(await orders.applyTransaction(tx({ amount_in_cents: 100 }))).toEqual({ ok: false, reason: "amount_mismatch" });
    expect(await orders.applyTransaction(tx({ currency: "USD" }))).toEqual({ ok: false, reason: "amount_mismatch" });
    expect(await orders.applyTransaction(tx({ reference: "PIL-NO" }))).toEqual({ ok: false, reason: "not_found" });
    expect((await orders.getOrder("PIL-TEST-1"))?.status).toBe("PENDING");
  });

  it("aprueba, saca lo pagado del carrito y no se devuelve con avisos viejos", async () => {
    const r = await orders.applyTransaction(tx({ status: "PENDING" }));
    expect(r).toMatchObject({ ok: true, status: "PENDING", changed: false });
    expect(await orders.applyTransaction(tx())).toMatchObject({ ok: true, status: "APPROVED", changed: true });
    expect((await users.loadCart(userId)).map((x) => x.id)).toEqual(["gef:2"]);
    // Aviso repetido o un PENDING atrasado no cambian nada.
    expect(await orders.applyTransaction(tx())).toMatchObject({ changed: false, status: "APPROVED" });
    expect(await orders.applyTransaction(tx({ status: "PENDING" }))).toMatchObject({ changed: false, status: "APPROVED" });
    expect(await orders.applyTransaction(tx({ id: "tx-2", status: "DECLINED" }))).toMatchObject({ changed: false, status: "APPROVED" });
    const o = await orders.getOrder("PIL-TEST-1");
    expect(o).toMatchObject({ status: "APPROVED", paymentMethod: "CARD" });
  });

  it("un pago rechazado se puede reintentar con otra transacción", async () => {
    await orders.createOrder(userId, "PIL-TEST-2", quote, shipping);
    expect(await orders.applyTransaction(tx({ id: "tx-3", reference: "PIL-TEST-2", status: "DECLINED" }))).toMatchObject({ status: "DECLINED", changed: true });
    expect(await orders.applyTransaction(tx({ id: "tx-3", reference: "PIL-TEST-2", status: "PENDING" }))).toMatchObject({ status: "DECLINED", changed: false });
    expect(await orders.applyTransaction(tx({ id: "tx-4", reference: "PIL-TEST-2" }))).toMatchObject({ status: "APPROVED", changed: true });
  });

  it("panel: primero lo pagado por comprar; solo se marca lo pagado", async () => {
    await orders.createOrder(userId, "PIL-TEST-3", quote, shipping);
    const list = await orders.listAllOrders();
    expect(list.slice(0, 2).every((o) => o.status === "APPROVED" && o.fulfillment === "pendiente")).toBe(true);
    expect(await orders.setFulfillment("PIL-TEST-1", "comprado")).toBe(true);
    expect(await orders.setFulfillment("PIL-TEST-3", "comprado")).toBe(false);
    expect((await orders.listOrders(userId)).map((o) => o.reference)).toEqual(["PIL-TEST-3", "PIL-TEST-2", "PIL-TEST-1"]);
  });
});
