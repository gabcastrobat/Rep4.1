import { afterEach, describe, expect, it, vi } from "vitest";
import { escapeHtml, fulfillmentEmail, paidAdminEmail, paidCustomerEmail, sendEmail } from "@/lib/email";
import { formatCop } from "@/lib/format";
import type { Order } from "@/lib/orders";

const order: Order = {
  id: "o-1",
  reference: "PIL-ABC-123",
  userId: "u-1",
  userEmail: "ana@example.com",
  status: "APPROVED",
  subtotal: 100_000,
  commissionRate: 0.03,
  commission: 3_000,
  total: 103_000,
  shipping: {
    fullName: "Ana <b>Gómez</b>",
    legalId: "1020304050",
    phone: "3001234567",
    address: "Calle 10 # 20-30 <script>alert(1)</script>",
    city: "Medellín",
    region: "Antioquia",
    notes: "",
  },
  fulfillment: "pendiente",
  createdAt: "2026-12-17T10:00:00.000Z",
  items: [
    { id: 1, storeId: "gef", productId: "gef:1", title: 'Jean "slim" <img src=x onerror=alert(1)>', url: "https://www.gef.co/products/jean", variantId: "11", variantTitle: "Talla: 32", unitPrice: 50_000, qty: 2 },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("correos de pedidos", () => {
  it("escapa el HTML de los datos de la tienda y del cliente", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    const msg = paidCustomerEmail(order)!;
    expect(msg.html).not.toContain("<script>");
    expect(msg.html).not.toContain("<img src=x");
    expect(msg.html).toContain("&lt;script&gt;");
    expect(msg.html).toContain(formatCop(103_000));
  });

  it("al cliente le llega su pedido con enlace si hay dominio", () => {
    vi.stubEnv("SITE_URL", "https://pilas.co/");
    const msg = paidCustomerEmail(order)!;
    expect(msg.to).toEqual(["ana@example.com"]);
    expect(msg.subject).toContain("PIL-ABC-123");
    expect(msg.html).toContain("https://pilas.co/pedidos/PIL-ABC-123");
    expect(msg.text).toContain("https://pilas.co/pedidos/PIL-ABC-123");
    // La misma clave en cada intento: Resend no manda dos veces el mismo correo.
    expect(msg.idempotencyKey).toBe("pedido-pagado/PIL-ABC-123");
  });

  it("los admins reciben el pedido; sin ADMIN_EMAILS no se manda nada", () => {
    vi.stubEnv("ADMIN_EMAILS", " Yo@Pilas.co , otra@pilas.co ");
    expect(paidAdminEmail(order)?.to).toEqual(["yo@pilas.co", "otra@pilas.co"]);
    vi.stubEnv("ADMIN_EMAILS", "");
    expect(paidAdminEmail(order)).toBeNull();
  });

  it("el estado de envío avisa solo los pasos que le importan al cliente", () => {
    expect(fulfillmentEmail(order, "pendiente")).toBeNull();
    const enviado = fulfillmentEmail(order, "enviado")!;
    expect(enviado.subject).toContain("En camino");
    expect(enviado.idempotencyKey).toBe("pedido-enviado/PIL-ABC-123");
    expect(fulfillmentEmail({ ...order, userEmail: undefined }, "enviado")).toBeNull();
  });

  it("manda a Resend con la llave y la clave de idempotencia", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "e-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const msg = paidCustomerEmail(order)!;
    expect(await sendEmail(msg, { apiKey: "re_test", from: "pilas. <pedidos@pilas.co>" })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer re_test");
    expect(headers["idempotency-key"]).toBe("pedido-pagado/PIL-ABC-123");
    expect(JSON.parse(init.body as string)).toMatchObject({ from: "pilas. <pedidos@pilas.co>", to: ["ana@example.com"] });
  });

  it("un correo que falla no lanza error, y sin configuración no se llama a Resend", async () => {
    const fetchMock = vi.fn(async () => new Response("nope", { status: 422 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sendEmail(paidCustomerEmail(order)!, { apiKey: "re_test", from: "x@pilas.co" })).toBe(false);
    fetchMock.mockClear();
    expect(await sendEmail(paidCustomerEmail(order)!, null)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
