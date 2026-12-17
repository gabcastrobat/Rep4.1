import { describe, expect, it } from "vitest";
import { orderMargin, parseCop, paymentFee, summarizeMargins } from "@/lib/margin";
import type { Order, OrderItem } from "@/lib/orders";

const item = (over: Partial<OrderItem> = {}): OrderItem => ({
  id: 1,
  storeId: "gef",
  productId: "gef:1",
  title: "Jean",
  url: "https://www.gef.co/products/jean",
  variantId: "11",
  unitPrice: 50_000,
  qty: 2,
  ...over,
});

const order = (items: OrderItem[], over: Partial<Order> = {}) => ({
  status: "APPROVED" as const,
  fulfillment: "comprado" as const,
  total: 103_000,
  commission: 3_000,
  items,
  ...over,
});

const noFee = paymentFee({});
const fee = paymentFee({ PAYMENT_FEE_RATE: "0.0265", PAYMENT_FEE_FIXED_COP: "700" });

describe("margen real", () => {
  it("lee la comisión de la pasarela y descarta valores absurdos", () => {
    expect(noFee).toEqual({ rate: 0, fixed: 0, configured: false });
    expect(fee).toEqual({ rate: 0.0265, fixed: 700, configured: true });
    expect(paymentFee({ PAYMENT_FEE_RATE: "5" })).toMatchObject({ rate: 0, configured: false });
    expect(paymentFee({ PAYMENT_FEE_RATE: "abc", PAYMENT_FEE_FIXED_COP: "-3" })).toMatchObject({ rate: 0, fixed: 0, configured: false });
  });

  it("sin todos los costos no hay margen, pero sí lo esperado", () => {
    const m = orderMargin(order([item({ purchaseCost: 100_000 }), item({ id: 2, productId: "gef:2" })]), fee);
    expect(m.margin).toBeNull();
    expect(m.cost).toBeNull();
    expect(m.missing).toBe(1);
    // 3.000 de comisión − (2,65 % de 103.000 = 2.730 + 700) = −430: la pasarela se come la comisión en pedidos chicos.
    expect(m.expected).toBe(3_000 - 2_730 - 700);
  });

  it("con los costos: total − tiendas − pasarela", () => {
    expect(orderMargin(order([item({ purchaseCost: 100_000 })]), noFee)).toMatchObject({ cost: 100_000, fee: 0, margin: 3_000, missing: 0 });
    // La tienda subió el precio: se perdió plata.
    expect(orderMargin(order([item({ purchaseCost: 105_000 })]), fee).margin).toBe(103_000 - 105_000 - 3_430);
    // Un producto que salió gratis o con descuento también cuenta (costo 0 no es "falta el costo").
    expect(orderMargin(order([item({ purchaseCost: 0 })]), noFee).margin).toBe(103_000);
  });

  it("el resumen suma solo pedidos pagados, no cancelados y con costos completos", () => {
    const s = summarizeMargins(
      [
        order([item({ purchaseCost: 100_000 })]),
        order([item({ purchaseCost: 98_000 })]),
        order([item()]),
        order([item({ purchaseCost: 1 })], { fulfillment: "cancelado" }),
        order([item({ purchaseCost: 1 })], { status: "PENDING" }),
      ],
      noFee,
    );
    expect(s).toEqual({ complete: 2, pending: 1, margin: 3_000 + 5_000, expected: 6_000 });
  });

  it("entiende los pesos como los escribe la gente", () => {
    expect(parseCop("120000")).toBe(120_000);
    expect(parseCop("$ 120.000")).toBe(120_000);
    expect(parseCop("120.000,00")).toBe(120_000);
    expect(parseCop("  ")).toBeNull();
    expect(parseCop("12a")).toBeNaN();
    expect(parseCop("-5")).toBeNaN();
  });
});
