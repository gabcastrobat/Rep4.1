import { describe, expect, it } from "vitest";
import fixture from "./fixtures/falabella-results.json";
import { categoryFromGsc, falabellaResultToDeal, parseCopText, parseFalabellaPage, type FalabellaResult } from "@/lib/falabella";
import { storeById } from "@/lib/stores";

const store = storeById("falabella")!;
const results = fixture as FalabellaResult[];

describe("Falabella", () => {
  it("usa el mejor precio abierto, no el de tarjeta CMR", () => {
    const deal = falabellaResultToDeal(results[0], store)!;
    expect(deal.productType).toBe("computador");
    expect(deal.price.total).toBe(2_389_900); // precio de evento
    expect(deal.price.iva).toBe(0); // portátil por debajo de 50 UVT
    expect(deal.referencePrice).toBe(4_685_780);
    expect(deal.discountPct).toBe(48);
    expect(deal.badge).toBe("Con CMR $ 2.299.900");
  });

  it("clasifica por el código de categoría", () => {
    expect(categoryFromGsc("G19020305")).toBe("tecnologia");
    expect(categoryFromGsc("G08020402")).toBe("ropa");
    expect(categoryFromGsc("G21010703")).toBeNull(); // ollas
    expect(falabellaResultToDeal({ ...results[0], GSCCategoryId: "G2102" }, store)).toBeNull();
  });

  it("lee precios en formato colombiano", () => {
    expect(parseCopText("2.299.900")).toBe(2_299_900);
    expect(parseCopText(undefined)).toBe(0);
  });

  it("extrae resultados del __NEXT_DATA__", () => {
    const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: { pageProps: { results: results.slice(0, 2) } },
    })}</script></html>`;
    expect(parseFalabellaPage(html)).toHaveLength(2);
    expect(() => parseFalabellaPage("<html></html>")).toThrow();
  });
});
