import { describe, expect, it } from "vitest";
import { computeTax, detectProductType, computerCap, mobileCap } from "@/lib/tax";

describe("detectProductType", () => {
  it("reconoce portátiles, celulares y tabletas por el nombre", () => {
    expect(detectProductType("Computador Portatil HP 15", [], "tecnologia")).toBe("computador");
    expect(detectProductType("Celular Samsung Galaxy A16", [], "tecnologia")).toBe("celular");
    expect(detectProductType("iPad 10 64GB", [], "tecnologia")).toBe("tablet");
  });

  it("un accesorio dentro de la categoría Celulares sigue gravado", () => {
    expect(detectProductType("Funda para iPhone 15", ["/Tecnología/Celulares/"], "tecnologia")).toBe("tecnologia");
  });

  it("audífonos y relojes en la categoría Celulares siguen gravados", () => {
    expect(detectProductType("Audífonos bluetooth WH-CH520", ["/Tecnología/Celulares/"], "tecnologia")).toBe("tecnologia");
    expect(detectProductType("Smartwatch Galaxy Watch 8", ["/Tecnología/Celulares/"], "tecnologia")).toBe("tecnologia");
  });

  it("usa la categoría cuando el nombre no lo dice", () => {
    expect(detectProductType("Lenovo IdeaPad Slim 3", ["/Tecnología/Computadores/Portátiles/"], "tecnologia")).toBe("computador");
  });

  it("la ropa siempre es ropa", () => {
    expect(detectProductType("Camisa slim fit", [], "ropa")).toBe("ropa");
  });
});

describe("computeTax", () => {
  it("separa el 19 % de un precio con IVA incluido", () => {
    const r = computeTax({ amount: 119_000, currency: "COP", fxToCop: 1, includesTax: true, productType: "ropa" });
    expect(r).toMatchObject({ base: 100_000, iva: 19_000, total: 119_000, taxLabel: "IVA 19 %" });
  });

  it("excluye un portátil por debajo de 50 UVT", () => {
    const r = computeTax({ amount: 1_799_640, currency: "COP", fxToCop: 1, includesTax: true, productType: "computador" });
    expect(r.iva).toBe(0);
    expect(r.total).toBe(1_799_640);
    expect(r.taxLabel).toBe("Excluido de IVA");
  });

  it("grava un portátil por encima de 50 UVT", () => {
    const r = computeTax({ amount: computerCap() + 1, currency: "COP", fxToCop: 1, includesTax: true, productType: "computador" });
    expect(r.ivaRate).toBe(0.19);
    expect(r.base + r.iva).toBe(r.total);
  });

  it("aplica el tope de 22 UVT a celulares", () => {
    expect(computeTax({ amount: mobileCap(), currency: "COP", fxToCop: 1, includesTax: true, productType: "celular" }).iva).toBe(0);
    expect(computeTax({ amount: mobileCap() + 1, currency: "COP", fxToCop: 1, includesTax: true, productType: "celular" }).iva).toBeGreaterThan(0);
  });

  it("convierte USD sin impuestos a COP y suma IVA", () => {
    const r = computeTax({ amount: 100, currency: "USD", fxToCop: 4000, includesTax: false, productType: "tecnologia" });
    expect(r).toMatchObject({ base: 400_000, iva: 76_000, total: 476_000, fxRate: 4000 });
  });

  it("respeta el impuesto que la tienda reporta aparte", () => {
    const r = computeTax({ amount: 100_000, currency: "COP", fxToCop: 1, includesTax: true, reportedTax: 19_000, productType: "ropa" });
    expect(r).toMatchObject({ base: 100_000, iva: 19_000, total: 119_000 });
  });
});
