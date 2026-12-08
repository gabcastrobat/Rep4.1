import { describe, expect, it } from "vitest";
import { buildQuote, parseCheckoutItems, parseShipping } from "@/lib/checkout";
import { parseCommissionRate, summarize } from "@/lib/pricing";
import { VariantsError, type ProductVariants } from "@/lib/variants";

const gef = { id: "gef:1", storeId: "gef", url: "https://www.gef.co/products/jean", variantId: "11", qty: 2 };
const studiof = { id: "studiof:9", storeId: "studiof", url: "https://www.studiof.com.co/blusa/p", variantId: "301", qty: 1 };

const fake = (by: Record<string, ProductVariants | Error>) => async (_store: string, url: string) => {
  const r = by[url];
  if (r instanceof Error) throw r;
  return r;
};

describe("comisión", () => {
  it("3 % por defecto, con tope del 20 %", () => {
    expect(parseCommissionRate(undefined)).toBe(0.03);
    expect(parseCommissionRate("")).toBe(0.03);
    expect(parseCommissionRate("0.05")).toBe(0.05);
    expect(parseCommissionRate("5")).toBe(0.2);
    expect(parseCommissionRate("-1")).toBe(0.03);
    expect(parseCommissionRate("abc")).toBe(0.03);
  });

  it("suma productos, comisión redondeada al peso y total", () => {
    const q = summarize(
      [{ id: "a", storeId: "gef", storeName: "Gef", title: "x", url: "u", variantId: "1", variantTitle: "M", unitPrice: 39_990, qty: 3 }],
      0.03,
    );
    expect(q.subtotal).toBe(119_970);
    expect(q.commission).toBe(3_599);
    expect(q.total).toBe(123_569);
  });
});

describe("checkout", () => {
  it("solo deja pasar productos de tiendas que se pagan en pilas., con talla y cantidad válidas", () => {
    const { items, problems } = parseCheckoutItems([
      gef,
      { ...gef, id: "falabella:1", storeId: "falabella", url: "https://www.falabella.com.co/x" },
      { ...studiof, variantId: undefined },
      { ...studiof, id: "studiof:2", qty: 50 },
      { ...gef, variantId: 11 },
    ]);
    expect(items.map((x) => x.id)).toEqual(["gef:1"]);
    expect(problems.map((p) => p.id)).toEqual(["falabella:1", "studiof:9", "studiof:2"]);
    expect(parseCheckoutItems([]).problems[0].message).toMatch(/vacío/);
  });

  it("cobra con el precio en vivo de la tienda, no con el del navegador", async () => {
    const { quote, problems } = await buildQuote(
      [gef, studiof],
      0.03,
      fake({
        [gef.url]: { title: "Jean recto", option: "Talla", variants: [{ id: "11", title: "32", available: true, price: 42_990 }] },
        [studiof.url]: { title: "Blusa", option: "Talla", variants: [{ id: "301", title: "M", available: true, price: 89_900 }] },
      }),
    );
    expect(problems).toEqual([]);
    expect(quote.lines.map((l) => [l.storeName, l.variantTitle, l.unitPrice])).toEqual([
      ["Gef", "Talla: 32", 42_990],
      ["Studio F", "Talla: M", 89_900],
    ]);
    expect(quote.subtotal).toBe(175_880);
    expect(quote.total).toBe(175_880 + 5_276);
  });

  it("reporta tallas agotadas, desaparecidas y productos que ya no existen", async () => {
    const { quote, problems } = await buildQuote(
      [gef, studiof, { ...studiof, id: "studiof:3", url: "https://www.studiof.com.co/otra/p" }],
      0.03,
      fake({
        [gef.url]: { title: "Jean", option: "Talla", variants: [{ id: "11", title: "32", available: false, price: 42_990 }] },
        [studiof.url]: { title: "Blusa", option: "Talla", variants: [{ id: "999", title: "S", available: true, price: 1 }] },
        "https://www.studiof.com.co/otra/p": new VariantsError("La tienda ya no tiene este producto", 404),
      }),
    );
    expect(quote.lines).toEqual([]);
    expect(problems).toEqual([
      { id: "gef:1", message: "Talla 32 agotada" },
      { id: "studiof:9", message: "Esa talla ya no existe, elige otra" },
      { id: "studiof:3", message: "La tienda ya no tiene este producto" },
    ]);
  });

  it("valida y limpia los datos de envío", () => {
    const ok = parseShipping({
      fullName: "  Ana   Gómez ",
      legalId: "1.020.304.050",
      phone: "+57 300 123 4567",
      address: "Calle 10 # 20-30",
      city: "Medellín",
      region: "Antioquia",
    });
    expect(ok.shipping).toMatchObject({ fullName: "Ana Gómez", legalId: "1020304050", phone: "3001234567", notes: "" });
    const bad = parseShipping({ fullName: "A", phone: "123" });
    expect(bad.shipping).toBeUndefined();
    expect(Object.keys(bad.errors).sort()).toEqual(["address", "city", "fullName", "legalId", "phone", "region"]);
  });
});
