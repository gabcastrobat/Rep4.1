import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import epicFixture from "./fixtures/epic-promotions.json";
import falabellaFixture from "./fixtures/falabella-results.json";
import gogFixture from "./fixtures/gog-catalog.json";
import hcFixture from "./fixtures/homecenter-results.json";
import vtexFixture from "./fixtures/olimpica-portatil.json";
import psFixture from "./fixtures/playstation-deals.json";
import suggest from "./fixtures/shopify-suggest.json";
import { epicElementToDeal, type EpicElement } from "@/lib/epic";
import { falabellaResultToDeal, type FalabellaResult } from "@/lib/falabella";
import { gogProductToDeal, type GogProduct } from "@/lib/gog";
import { homecenterResultToDeal, type HomecenterResult } from "@/lib/homecenter";
import { isAffiliateUrl, outboundHref, outboundRel, parseOrigin, parseOutbound } from "@/lib/outbound";
import { psProductToDeal, type PsProduct } from "@/lib/playstation";
import { fromSuggest, shopifyItemToDeal, type ShopifySuggestProduct } from "@/lib/shopify";
import { parseSteamResults, steamRowToDeal } from "@/lib/steam";
import { storeById } from "@/lib/stores";
import { SUBSCRIPTIONS } from "@/lib/subscriptions";
import { normalizeVtexProduct, type VtexProduct } from "@/lib/vtex";
import type { Deal } from "@/lib/types";

const store = (id: string) => storeById(id)!;
const steamHtml = readFileSync(path.join(import.meta.dirname, "fixtures/steam-search.html"), "utf8");

/** Ofertas reales armadas desde los fixtures de cada integración. */
const realDeals: [string, (Deal | null)[]][] = [
  ["VTEX", [normalizeVtexProduct(vtexFixture as VtexProduct, store("olimpica"), 4000)]],
  ["Shopify", (suggest as Record<string, ShopifySuggestProduct[]>).gef.map((p) => shopifyItemToDeal(fromSuggest(p)!, store("gef")))],
  ["Falabella", (falabellaFixture as FalabellaResult[]).map((r) => falabellaResultToDeal(r, store("falabella")))],
  ["Homecenter", (hcFixture as HomecenterResult[]).map((r) => homecenterResultToDeal(r, store("homecenter")))],
  ["Steam", parseSteamResults(steamHtml).map((r) => steamRowToDeal(r, store("steam")))],
  ["PlayStation", (psFixture as PsProduct[]).map((p) => psProductToDeal(p, store("playstation"), 4000))],
  ["Epic", (epicFixture as EpicElement[]).map((e) => epicElementToDeal(e, store("epic")))],
  ["GOG", (gogFixture as GogProduct[]).map((p) => gogProductToDeal(p, store("gog"), 4000))],
];

describe("parseOutbound", () => {
  it.each(realDeals)("acepta los enlaces reales de %s y reconoce la tienda", (_name, deals) => {
    const valid = deals.filter((d): d is Deal => d !== null);
    expect(valid.length).toBeGreaterThan(0);
    for (const d of valid) {
      expect(parseOutbound(d.url)?.destination, d.url).toEqual({ id: d.storeId, kind: "tienda" });
    }
  });

  it("acepta la página oficial y Lank de cada suscripción", () => {
    for (const s of SUBSCRIPTIONS) {
      expect(parseOutbound(s.url)?.destination.kind, s.url).toBe("suscripcion");
      if (s.lankUrl) expect(parseOutbound(s.lankUrl)?.destination).toEqual({ id: "lank", kind: "lank" });
    }
  });

  it.each([
    ["dominio ajeno", "https://evil.example/www.falabella.com.co"],
    ["subdominio parecido", "https://www.falabella.com.co.evil.example/"],
    ["usuario en la URL", "https://www.falabella.com.co@evil.example/"],
    ["credenciales con host válido", "https://x:y@www.falabella.com.co/"],
    ["http sin cifrar", "http://www.falabella.com.co/"],
    ["javascript:", "javascript:alert(1)"],
    ["ruta relativa al protocolo", "//evil.example"],
    ["vacío", ""],
  ])("rechaza %s", (_name, url) => {
    expect(parseOutbound(url)).toBeNull();
  });

  it("no distingue mayúsculas en el host", () => {
    expect(parseOutbound("https://STORE.SteamPowered.com/app/1/")?.destination.id).toBe("steam");
  });
});

describe("outboundHref", () => {
  it("pasa por /api/go con la URL y el origen", () => {
    const url = "https://www.gef.co/products/camiseta?variant=1&x=2";
    const href = outboundHref(url, "tarjeta");
    const params = new URL(href, "https://pilas.test").searchParams;
    expect(href.startsWith("/api/go?")).toBe(true);
    expect(params.get("u")).toBe(url);
    expect(params.get("from")).toBe("tarjeta");
  });

  it("enlaza directo si el destino no es conocido, para no romper el botón", () => {
    expect(outboundHref("https://otra-tienda.example/p/1", "tarjeta")).toBe("https://otra-tienda.example/p/1");
  });
});

describe("parseOrigin", () => {
  it("solo acepta orígenes conocidos", () => {
    expect(parseOrigin("plan")).toBe("plan");
    expect(parseOrigin("<script>")).toBeNull();
    expect(parseOrigin(null)).toBeNull();
  });
});

describe("outboundRel e isAffiliateUrl", () => {
  const url = "https://www.gef.co/products/camiseta";

  it("marca sponsored solo los enlaces de tiendas con programa activo", () => {
    expect(outboundRel(url, ["gef"])).toBe("noopener noreferrer nofollow sponsored");
    expect(outboundRel(url, ["steam"])).toBe("noopener noreferrer nofollow");
    expect(outboundRel(url, [])).toBe("noopener noreferrer nofollow");
  });

  it("un destino desconocido nunca es de afiliado", () => {
    expect(isAffiliateUrl("https://otra-tienda.example/p/1", ["gef"])).toBe(false);
  });
});
