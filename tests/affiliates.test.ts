import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activeAffiliateIds,
  activeAffiliateNames,
  affiliateDisclosure,
  applyRule,
  parseAffiliates,
  withAffiliate,
} from "@/lib/affiliates";

const product = new URL("https://www.gef.co/products/camiseta?variant=7");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("parseAffiliates", () => {
  it("lee params y template", () => {
    const rules = parseAffiliates(
      JSON.stringify({
        gef: { params: { ref: "PILAS" } },
        falabella: { template: "https://red.example/click?id=9&destino={url}" },
      }),
    );
    expect([...rules.keys()]).toEqual(["gef", "falabella"]);
  });

  it("sin variable no hay afiliados", () => {
    expect(parseAffiliates(undefined).size).toBe(0);
    expect(parseAffiliates("  ").size).toBe(0);
  });

  it("con JSON inválido no activa ninguno", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(parseAffiliates("{gef:").size).toBe(0);
    expect(parseAffiliates("[]").size).toBe(0);
  });

  it.each([
    ["id que no existe", { tiendafalsa: { params: { ref: "x" } } }],
    ["template sin {url}", { gef: { template: "https://red.example/click?id=9" } }],
    ["template http", { gef: { template: "http://red.example/?u={url}" } }],
    ["params vacíos", { gef: { params: {} } }],
    ["param que no es texto", { gef: { params: { ref: 5 } } }],
    ["sin params ni template", { gef: { ref: "x" } }],
  ])("ignora %s", (_name, config) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(parseAffiliates(JSON.stringify(config)).size).toBe(0);
  });

  it("acepta servicios de suscripción y Lank", () => {
    const rules = parseAffiliates(JSON.stringify({ spotify: { params: { a: "1" } }, lank: { params: { r: "2" } } }));
    expect([...rules.keys()]).toEqual(["spotify", "lank"]);
  });
});

describe("applyRule", () => {
  it("agrega los parámetros sin perder los del producto", () => {
    const out = applyRule(product, { params: { ref: "PILAS", utm_source: "pilas" } });
    expect(out.searchParams.get("variant")).toBe("7");
    expect(out.searchParams.get("ref")).toBe("PILAS");
    expect(out.searchParams.get("utm_source")).toBe("pilas");
    expect(product.searchParams.has("ref")).toBe(false);
  });

  it("envuelve la URL codificada en el template de la red", () => {
    const out = applyRule(product, { template: "https://red.example/click?id=9&destino={url}" });
    expect(out.hostname).toBe("red.example");
    expect(out.searchParams.get("destino")).toBe(product.toString());
  });
});

describe("withAffiliate con AFFILIATES", () => {
  it("aplica la regla de la tienda y deja igual las demás", () => {
    vi.stubEnv("AFFILIATES", JSON.stringify({ gef: { params: { ref: "PILAS" } } }));
    const gef = withAffiliate(product, { id: "gef", kind: "tienda" });
    expect(gef.affiliate).toBe(true);
    expect(gef.url.searchParams.get("ref")).toBe("PILAS");

    const steamUrl = new URL("https://store.steampowered.com/app/1/");
    const steam = withAffiliate(steamUrl, { id: "steam", kind: "tienda" });
    expect(steam).toEqual({ url: steamUrl, affiliate: false });
    expect(steam.url).not.toBe(steamUrl);
  });

  it("toma los cambios de la variable", () => {
    vi.stubEnv("AFFILIATES", "");
    expect(activeAffiliateIds()).toEqual([]);
    vi.stubEnv("AFFILIATES", JSON.stringify({ steam: { params: { a: "1" } } }));
    expect(activeAffiliateIds()).toEqual(["steam"]);
  });
});

describe("affiliateDisclosure", () => {
  it("sin programas dice que no hay afiliación", () => {
    vi.stubEnv("AFFILIATES", "");
    expect(affiliateDisclosure("tiendas")).toBe("Pilas no está afiliado a ninguna de las tiendas.");
    expect(affiliateDisclosure("servicios")).toBe("Pilas no está afiliado a ninguno de estos servicios.");
  });

  it("cada página nombra solo sus programas activos", () => {
    vi.stubEnv(
      "AFFILIATES",
      JSON.stringify({
        gef: { params: { a: "1" } },
        spotify: { params: { a: "1" } },
        steam: { params: { a: "1" } },
        lank: { params: { a: "1" } },
        falabella: { params: { a: "1" } },
      }),
    );
    expect(activeAffiliateNames("tiendas")).toEqual(["Gef", "Steam", "Falabella"]);
    expect(activeAffiliateNames("servicios")).toEqual(["Spotify", "Lank"]);
    const text = affiliateDisclosure("tiendas");
    expect(text).toContain("(Gef, Steam y Falabella)");
    expect(text).toContain("puede recibir una comisión");
    expect(affiliateDisclosure("servicios")).toContain("(Spotify y Lank)");
  });

  it("si solo hay programas de suscripciones, la portada sigue diciendo que no hay afiliación", () => {
    vi.stubEnv("AFFILIATES", JSON.stringify({ spotify: { params: { a: "1" } } }));
    expect(affiliateDisclosure("tiendas")).toBe("Pilas no está afiliado a ninguna de las tiendas.");
  });
});
