import { describe, expect, it } from "vitest";
import gogFixture from "./fixtures/gog-catalog.json";
import hcFixture from "./fixtures/homecenter-results.json";
import { gogProductToDeal, type GogProduct } from "@/lib/gog";
import { homecenterResultToDeal, isHomecenterTech, parseHomecenterPage, type HomecenterResult } from "@/lib/homecenter";
import { storeById } from "@/lib/stores";

const homecenter = storeById("homecenter")!;
const gog = storeById("gog")!;
const results = hcFixture as HomecenterResult[];

describe("Homecenter", () => {
  it("toma el precio de internet y tacha el normal", () => {
    const d = homecenterResultToDeal(results[1], homecenter)!; // Portátil Dell $1.914.900
    expect(d.productType).toBe("computador");
    expect(d.price.total).toBe(1_914_900);
    expect(d.price.iva).toBe(0); // portátil bajo 50 UVT
    expect(d.referencePrice).toBe(2_399_900);
    expect(d.discountPct).toBe(20);
    expect(d.url).toBe(`https://www.homecenter.com.co/homecenter-co/product/${results[1].productId}/`);
  });

  it("un portátil sobre 50 UVT paga IVA", () => {
    const d = homecenterResultToDeal(results[0], homecenter)!; // $3.739.900
    expect(d.price.ivaRate).toBe(0.19);
  });

  it("sin precio de internet no hay descuento", () => {
    const d = homecenterResultToDeal(results[2], homecenter)!;
    expect(d.referencePrice).toBeUndefined();
    expect(d.discountPct).toBe(0);
  });

  it("deja pasar televisores y descarta muebles llamados 'consola'", () => {
    const tv = homecenterResultToDeal(results[3], homecenter)!;
    expect(tv.productType).toBe("tecnologia");
    expect(tv.discountPct).toBe(50);
    expect(homecenterResultToDeal(results[4], homecenter)).toBeNull();
    expect(isHomecenterTech("0211010102")).toBe(true);
    expect(isHomecenterTech("0417020702")).toBe(false);
    expect(isHomecenterTech(undefined)).toBe(false);
  });

  it("extrae resultados del __NEXT_DATA__ y tolera páginas sin listado", () => {
    const page = (pageProps: unknown) =>
      `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script>`;
    expect(parseHomecenterPage(page({ searchProps: { searchData: { results } } }))).toHaveLength(5);
    expect(parseHomecenterPage(page({ categoryProps: {} }))).toEqual([]);
    expect(() => parseHomecenterPage("<html></html>")).toThrow();
  });
});

describe("GOG", () => {
  it("pasa el precio regional en dólares a pesos y suma el IVA", () => {
    const p = (gogFixture as GogProduct[])[0]; // Heroes 3: US$2,05 antes US$4,09
    const d = gogProductToDeal(p, gog, 4000)!;
    expect(d.category).toBe("juegos");
    expect(d.price.base).toBe(8_200);
    expect(d.price.iva).toBe(1_558);
    expect(d.price.total).toBe(9_758);
    expect(d.discountPct).toBe(50);
    expect(d.brand).toBe("Windows");
    expect(d.url).toContain("gog.com/es/game/");
  });

  it("descarta productos sin precio", () => {
    expect(gogProductToDeal({ id: "1", slug: "x", title: "X", price: null }, gog, 4000)).toBeNull();
  });
});
