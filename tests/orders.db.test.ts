import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Pedidos contra un Postgres de verdad. Solo corre con TEST_DATABASE_URL (una base desechable: la vacía).
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5433/pilas npx vitest run tests/orders.db.test.ts
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("pedidos en la base de datos", () => {
  type Db = typeof import("@/lib/db");
  type Orders = typeof import("@/lib/orders");
  type Users = typeof import("@/lib/users");
  type Limits = typeof import("@/lib/rate-limit");
  type Health = typeof import("@/lib/health");
  type Fx = typeof import("@/lib/fx");
  type History = typeof import("@/lib/price-history");
  type Alerts = typeof import("@/lib/alerts");
  type Ops = typeof import("@/lib/daily-ops");
  let db: Db, orders: Orders, users: Users, limits: Limits, health: Health, fx: Fx, history: History, alerts: Alerts, ops: Ops;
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
    limits = await import("@/lib/rate-limit");
    health = await import("@/lib/health");
    fx = await import("@/lib/fx");
    history = await import("@/lib/price-history");
    alerts = await import("@/lib/alerts");
    ops = await import("@/lib/daily-ops");
    await db.db().query(
      "DROP TABLE IF EXISTS order_items, orders, carts, users, rate_limits, schema_migrations, source_health, fx_rates, price_history, price_alerts CASCADE",
    );
    // Una base creada antes de la casilla de términos: `orders` sin terms_accepted_at ni terms_version.
    await db.db().query(`
      CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), google_sub text UNIQUE NOT NULL, email text NOT NULL,
        name text, image text, created_at timestamptz NOT NULL DEFAULT now(), last_login_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reference text UNIQUE NOT NULL, user_id uuid NOT NULL REFERENCES users(id),
        status text NOT NULL DEFAULT 'PENDING', subtotal_cop integer NOT NULL, commission_rate numeric(5,4) NOT NULL, commission_cop integer NOT NULL,
        total_cop integer NOT NULL, shipping jsonb NOT NULL, wompi_transaction_id text, payment_method text,
        fulfillment text NOT NULL DEFAULT 'pendiente', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
      INSERT INTO users (id, google_sub, email) VALUES ('00000000-0000-0000-0000-000000000001', 'g-viejo', 'viejo@example.com');
      INSERT INTO orders (reference, user_id, subtotal_cop, commission_rate, commission_cop, total_cop, shipping)
        VALUES ('PIL-VIEJO', '00000000-0000-0000-0000-000000000001', 1000, 0.03, 30, 1030, '{}');
    `);
    // Dos arranques a la vez no chocan al crear el esquema.
    await Promise.all([db.ensureSchema(), db.ensureSchema()]);
    userId = await users.upsertGoogleUser({ sub: "g-1", email: "Ana@Example.com", name: "Ana", image: null });
  });

  afterAll(async () => {
    await db?.db().end();
  });

  it("corre cada migración una sola vez, aunque arranquen dos funciones a la vez", async () => {
    const { rows } = await db.db().query<{ id: number }>("SELECT id FROM schema_migrations ORDER BY id");
    expect(rows.map((r) => r.id)).toEqual(db.MIGRATIONS.map((m) => m.id));
    expect(db.MIGRATIONS.map((m) => m.id)).toEqual([...db.MIGRATIONS.keys()].map((i) => i + 1));
  });

  it("una base vieja recibe las columnas nuevas sin perder pedidos", async () => {
    const viejo = await orders.getOrder("PIL-VIEJO");
    expect(viejo).toMatchObject({ total: 1030 });
    expect(viejo?.termsVersion).toBeUndefined();
    expect(viejo?.termsAcceptedAt).toBeUndefined();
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

  it("guarda la versión de los términos que aceptó el cliente", async () => {
    await orders.createOrder(userId, "PIL-TEST-T", quote, shipping, "2026-12-17");
    const o = await orders.getOrder("PIL-TEST-T");
    expect(o?.termsVersion).toBe("2026-12-17");
    expect(Date.now() - Date.parse(o?.termsAcceptedAt ?? "")).toBeLessThan(60_000);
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
    // Guardar el mismo estado otra vez no cuenta como cambio (no se repite el correo al cliente).
    expect(await orders.setFulfillment("PIL-TEST-1", "comprado")).toBe(false);
    expect(await orders.setFulfillment("PIL-TEST-3", "comprado")).toBe(false);
    expect((await orders.listOrders(userId)).map((o) => o.reference)).toEqual(["PIL-TEST-3", "PIL-TEST-2", "PIL-TEST-T", "PIL-TEST-1"]);
  });

  it("el límite de peticiones se cuenta en la base y se reinicia con la ventana", async () => {
    const rule = { bucket: "test", limit: 2, windowSec: 60 };
    expect((await limits.rateLimit(rule, "1.2.3.4")).ok).toBe(true);
    expect((await limits.rateLimit(rule, "1.2.3.4")).ok).toBe(true);
    const third = await limits.rateLimit(rule, "1.2.3.4");
    expect(third.ok).toBe(false);
    expect(third.retryAfter).toBeGreaterThan(0);
    expect(third.retryAfter).toBeLessThanOrEqual(60);
    // Otra IP tiene su propio conteo, y la IP no queda guardada tal cual.
    expect((await limits.rateLimit(rule, "5.6.7.8")).ok).toBe(true);
    const { rows } = await db.db().query<{ key: string }>("SELECT key FROM rate_limits WHERE bucket = 'test'");
    expect(rows.every((r) => !r.key.includes("1.2.3.4"))).toBe(true);
    // Ventana vencida: vuelve a empezar.
    await db.db().query("UPDATE rate_limits SET window_start = now() - interval '2 minutes' WHERE bucket = 'test'");
    expect(await limits.rateLimit(rule, "1.2.3.4")).toMatchObject({ ok: true });
    // El job diario borra lo de hace más de un día.
    await db.db().query("UPDATE rate_limits SET window_start = now() - interval '2 days' WHERE bucket = 'test'");
    expect(await limits.pruneRateLimits()).toBe(2);
  });

  const backdate = (ref: string, interval: string) =>
    db.db().query(`UPDATE orders SET created_at = now() - interval '${interval}' WHERE reference = $1`, [ref]);
  const statusOf = async (ref: string) => (await orders.getOrder(ref))?.status;

  it("una transacción todavía pendiente deja guardado su id", async () => {
    await orders.createOrder(userId, "PIL-TEST-P", quote, shipping);
    expect(await orders.applyTransaction(tx({ id: "tx-p", reference: "PIL-TEST-P", status: "PENDING" }))).toMatchObject({
      status: "PENDING",
      changed: false,
    });
    const { rows } = await db.db().query("SELECT wompi_transaction_id FROM orders WHERE reference = 'PIL-TEST-P'");
    expect(rows[0].wompi_transaction_id).toBe("tx-p");
  });

  it("la revisión diaria aplica lo que diga Wompi y vence lo abandonado", async () => {
    await orders.createOrder(userId, "PIL-TEST-Q", quote, shipping); // nunca llegó a Wompi
    await orders.createOrder(userId, "PIL-TEST-R", quote, shipping); // un PSE que Wompi aún da por pendiente
    await orders.applyTransaction(tx({ id: "tx-r", reference: "PIL-TEST-R", status: "PENDING" }));
    await orders.createOrder(userId, "PIL-TEST-S", quote, shipping); // recién creado: no se toca
    await backdate("PIL-TEST-P", "1 hour");
    await backdate("PIL-TEST-Q", "2 days");
    await backdate("PIL-TEST-R", "2 days");

    const wompi: Record<string, ReturnType<typeof tx>> = {
      "tx-p": tx({ id: "tx-p", reference: "PIL-TEST-P", status: "APPROVED" }),
      "tx-r": tx({ id: "tx-r", reference: "PIL-TEST-R", status: "PENDING" }),
    };
    const r = await orders.reconcilePendingOrders(async (id) => wompi[id] ?? null);
    expect(r).toEqual({ checked: 2, approved: ["PIL-TEST-P"], updated: 1, expired: 1 });
    expect(await statusOf("PIL-TEST-P")).toBe("APPROVED");
    expect(await statusOf("PIL-TEST-Q")).toBe("EXPIRED");
    expect(await statusOf("PIL-TEST-R")).toBe("PENDING");
    expect(await statusOf("PIL-TEST-S")).toBe("PENDING");

    // Sin llave privada de Wompi: no consulta, y R (de 2 días) también vence.
    expect(await orders.reconcilePendingOrders(null)).toEqual({ checked: 0, approved: [], updated: 0, expired: 1 });
    expect(await statusOf("PIL-TEST-R")).toBe("EXPIRED");
  });

  it("un pedido vencido igual recibe un pago aprobado que llega tarde", async () => {
    expect(await orders.applyTransaction(tx({ id: "tx-q", reference: "PIL-TEST-Q", status: "PENDING" }))).toMatchObject({
      status: "EXPIRED",
      changed: false,
    });
    expect(await orders.applyTransaction(tx({ id: "tx-q", reference: "PIL-TEST-Q" }))).toMatchObject({ status: "APPROVED", changed: true });
  });

  it("guarda lo pagado en la tienda, solo en pedidos pagados", async () => {
    const paid = (await orders.getOrder("PIL-TEST-1"))!;
    const [a, b] = paid.items;
    expect(await orders.setItemPurchase(a.id, 84_000, "GEF-998")).toBe(true);
    let o = (await orders.getOrder("PIL-TEST-1"))!;
    expect(o.items[0]).toMatchObject({ purchaseCost: 84_000, storeOrderRef: "GEF-998" });
    expect(o.items[0].purchasedAt).toBeTruthy();
    expect(o.items[1].purchaseCost).toBeUndefined();
    expect(b.id).not.toBe(a.id);
    // Corregir: null borra el costo y la fecha.
    expect(await orders.setItemPurchase(a.id, null, null)).toBe(true);
    o = (await orders.getOrder("PIL-TEST-1"))!;
    expect(o.items[0].purchaseCost).toBeUndefined();
    expect(o.items[0].purchasedAt).toBeUndefined();
    // Un pedido sin pagar no se marca.
    const pending = (await orders.getOrder("PIL-TEST-S"))!;
    expect(await orders.setItemPurchase(pending.items[0].id, 1_000, null)).toBe(false);
    // Un costo negativo lo rechaza la base.
    await expect(orders.setItemPurchase(a.id, -1, null)).rejects.toThrow();
  });

  it("guarda la salud de cada día y encuentra las tiendas caídas", async () => {
    const src = (id: string, ok: boolean, count: number, error?: string) => ({ storeId: id, storeName: id, ok, count, error });
    await health.saveSourceHealth("2026-12-16", [src("gef", true, 0), src("steam", true, 50)]);
    await health.saveSourceHealth("2026-12-17", [src("gef", false, 0, "HTTP 403"), src("steam", true, 48)]);
    // Correr el job dos veces el mismo día reemplaza, no duplica.
    await health.saveSourceHealth("2026-12-17", [src("gef", false, 0, "HTTP 403"), src("steam", true, 49)]);
    const rows = await health.recentHealth(7, "2026-12-17");
    expect(rows).toHaveLength(4);
    expect(rows.find((r) => r.storeId === "steam" && r.day === "2026-12-17")?.count).toBe(49);
    expect(health.failingStores(rows, "2026-12-17").map((s) => s.storeId)).toEqual(["gef"]);
  });

  it("si los proveedores de la TRM fallan, usa la última guardada", async () => {
    await fx.saveFxRate({ usdCop: 3_901.25, source: "TRM (Superfinanciera)", date: "2026-12-15" });
    await fx.saveFxRate({ usdCop: 3_912.5, source: "TRM (Superfinanciera)", date: "2026-12-16" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await fx.loadUsdCop(async () => null)).toEqual({ usdCop: 3_912.5, source: "Última TRM guardada", date: "2026-12-16" });
    warn.mockRestore();
    // Una tasa nueva se guarda sola.
    await fx.loadUsdCop(async () => ({ usdCop: 3_920, source: "ExchangeRate-API", date: "2026-12-17" }));
    expect(await fx.lastSavedFxRate()).toMatchObject({ usdCop: 3_920, date: "2026-12-17" });
  });

  const deal = (id: string, total: number, over: Partial<import("@/lib/types").Deal> = {}): import("@/lib/types").Deal => ({
    id,
    title: `Producto ${id}`,
    brand: "",
    storeId: id.includes(":") ? id.split(":")[0] : "steam",
    storeName: "Tienda",
    category: "tecnologia",
    productType: "tecnologia",
    url: "https://www.falabella.com.co/falabella-co/product/1/x",
    price: { base: total, iva: 0, ivaRate: 0, total, taxLabel: "", sourceCurrency: "COP", fxRate: 1 },
    referencePrice: total * 2,
    discountPct: 50,
    savings: total,
    suspicious: false,
    ...over,
  });

  it("guarda el precio más bajo de cada día y lo usa para opinar", async () => {
    for (let d = 1; d <= 9; d++) await history.recordPrices([deal("falabella:10", 1_000_000)], `2026-12-0${d}`);
    // Dos veces el mismo día (vitrina y búsqueda): queda el más bajo.
    expect(await history.recordPrices([deal("falabella:10", 900_000), deal("falabella:10", 950_000), deal("730", 50_000)], "2026-12-10")).toBe(2);
    await history.recordPrices([deal("falabella:10", 990_000)], "2026-12-10");
    const h = await history.priceHistory(["falabella:10", "steam:730", "nada:1"], "2026-12-10");
    expect(h.get("falabella:10")).toHaveLength(10);
    expect(h.get("falabella:10")!.at(-1)).toEqual({ day: "2026-12-10", price: 900_000 });
    expect(h.get("steam:730")).toEqual([{ day: "2026-12-10", price: 50_000 }]);
    expect(h.has("nada:1")).toBe(false);

    const result = { query: "", category: "todo" as const, deals: [deal("falabella:10", 900_000), deal("730", 50_000)], sources: [], fetchedAt: "" };
    const out = await history.withInsights(result, "2026-12-10");
    expect(out.deals[0].insight).toEqual({ kind: "lowest", days: 9 });
    expect(out.deals[1].insight).toBeUndefined();
    // Al otro día vuelve a subir: avisa que estuvo más barato.
    const next = await history.withInsights({ ...result, deals: [deal("falabella:10", 1_000_000)] }, "2026-12-11");
    expect(next.deals[0].insight).toEqual({ kind: "cheaper-before", day: "2026-12-10", price: 900_000 });
  });

  const input = (id: string, price: number, target: number) => ({
    dealKey: id,
    storeId: id.split(":")[0],
    category: "tecnologia" as const,
    title: `Producto ${id}`,
    url: "https://www.falabella.com.co/falabella-co/product/1/x",
    price,
    target,
  });

  it("crea, cambia y borra alertas, con un máximo por usuario", async () => {
    const a = await alerts.upsertAlert(userId, input("falabella:20", 500_000, 450_000));
    expect(a).toMatchObject({ ok: true, created: true, alert: { target: 450_000, active: true, storeName: "Falabella" } });
    // Pedirla otra vez para el mismo producto la actualiza, no la duplica.
    const again = await alerts.upsertAlert(userId, input("falabella:20", 480_000, 400_000));
    expect(again).toMatchObject({ ok: true, created: false, alert: { target: 400_000 } });
    expect((await alerts.listAlerts(userId)).filter((x) => x.dealKey === "falabella:20")).toHaveLength(1);

    const id = a.ok ? a.alert.id : 0;
    const otro = await users.upsertGoogleUser({ sub: "g-2", email: "otro@example.com", name: null, image: null });
    expect(await alerts.retargetAlert(otro, id, 1_000)).toBe(false);
    expect(await alerts.deleteAlert(otro, id)).toBe(false);
    expect(await alerts.retargetAlert(userId, id, 300_000)).toBe(true);
    expect((await alerts.listAlerts(userId))[0].target).toBe(300_000);
    expect(await alerts.deleteAlert(userId, id)).toBe(true);
    expect(await alerts.listAlerts(userId)).toEqual([]);

    // El tope: con MAX_ALERTS activas no entra otra, pero la de un producto que ya vigila sí se puede cambiar.
    for (let i = 0; i < alerts.MAX_ALERTS; i++) await alerts.upsertAlert(otro, input(`falabella:${100 + i}`, 10_000, 9_000));
    expect(await alerts.upsertAlert(otro, input("falabella:999", 10_000, 9_000))).toEqual({ ok: false, reason: "limit" });
    expect((await alerts.upsertAlert(otro, input("falabella:100", 10_000, 8_000))).ok).toBe(true);
    await db.db().query("DELETE FROM price_alerts WHERE user_id = $1", [otro]);
  });

  it("el job busca lo que nadie vio, avisa una sola vez y deja la alerta cumplida", async () => {
    const day = "2026-12-12";
    await alerts.upsertAlert(userId, input("falabella:30", 600_000, 500_000)); // vista en la vitrina, llega a la meta
    await alerts.upsertAlert(userId, input("falabella:31", 300_000, 200_000)); // vista, pero no llega
    await alerts.upsertAlert(userId, input("falabella:32", 90_000, 80_000)); // nadie la vio: se busca en la tienda
    await alerts.upsertAlert(userId, input("falabella:33", 70_000, 60_000)); // se busca y no aparece
    await history.recordPrices([deal("falabella:30", 499_000), deal("falabella:31", 290_000)], day);

    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "pilas. <alertas@pilas.test>";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "e-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const looked: string[] = [];
    const lookup = async (w: { dealKey: string }) => {
      looked.push(w.dealKey);
      return w.dealKey === "falabella:32" ? [deal("falabella:32", 79_900), deal("falabella:77", 1_000)] : [deal("falabella:88", 1_000)];
    };
    try {
      const r = await ops.runPriceAlerts(day, { lookup });
      expect(looked.sort()).toEqual(["falabella:32", "falabella:33"]);
      expect(r).toEqual({ looked: 2, found: 1, refreshed: 3, due: 2, notified: 2 });
      // Solo se guardó el producto que coincide, no los demás resultados de la búsqueda.
      expect((await history.priceHistory(["falabella:77", "falabella:88"], day)).size).toBe(0);
      const bodies = fetchMock.mock.calls.map((c) => JSON.parse(((c as unknown as [string, RequestInit])[1].body as string)));
      expect(bodies.map((b) => b.subject).sort()).toEqual([expect.stringContaining("Producto falabella:30"), expect.stringContaining("Producto falabella:32")]);

      const list = await alerts.listAlerts(userId);
      const by = (k: string) => list.find((x) => x.dealKey === k)!;
      expect(by("falabella:30")).toMatchObject({ active: false, notifiedPrice: 499_000, lastPrice: 499_000, lastSeenDay: day });
      expect(by("falabella:31")).toMatchObject({ active: true, lastPrice: 290_000 });
      expect(by("falabella:33")).toMatchObject({ active: true, lastPrice: 70_000 });
      expect(by("falabella:33").lastSeenDay).toBeUndefined();

      // Si el job corre otra vez el mismo día no repite correos.
      fetchMock.mockClear();
      expect(await ops.runPriceAlerts(day, { lookup: async () => [] })).toMatchObject({ due: 0, notified: 0 });
      expect(fetchMock).not.toHaveBeenCalled();

      // Sin correo configurado no se marca nada: la alerta sigue esperando.
      delete process.env.RESEND_API_KEY;
      await alerts.retargetAlert(userId, by("falabella:31").id, 295_000);
      expect(await ops.runPriceAlerts(day, { lookup: async () => [] })).toMatchObject({ due: 1, notified: 0 });
      expect((await alerts.listAlerts(userId)).find((x) => x.dealKey === "falabella:31")?.active).toBe(true);
    } finally {
      delete process.env.RESEND_API_KEY;
      delete process.env.EMAIL_FROM;
      vi.unstubAllGlobals();
    }
  });

  it("borra el historial de hace más de medio año", async () => {
    await history.recordPrices([deal("falabella:40", 1_000)], "2020-01-01");
    expect(await history.pruneHistory()).toBeGreaterThanOrEqual(1);
    expect((await history.priceHistory(["falabella:40"], "2020-01-01")).size).toBe(0);
  });
});
