import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import epicFixture from "./fixtures/epic-promotions.json";
import psFixture from "./fixtures/playstation-deals.json";
import { epicElementToDeal, type EpicElement } from "@/lib/epic";
import { parsePsPrice, psProductToDeal, type PsProduct } from "@/lib/playstation";
import { parseColPrice, parseSteamResults, steamRowToDeal } from "@/lib/steam";
import { storeById } from "@/lib/stores";

const steam = storeById("steam")!;
const ps = storeById("playstation")!;
const epic = storeById("epic")!;

describe("Steam", () => {
  const html = readFileSync(path.join(import.meta.dirname, "fixtures/steam-search.html"), "utf8");

  it("lee precio en COP y descuento del HTML de búsqueda", () => {
    const rows = parseSteamResults(html);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      appid: "1091500",
      title: "Cyberpunk 2077",
      final: 59_700,
      original: 199_000,
      discount: 70,
      url: "https://store.steampowered.com/app/1091500/Cyberpunk_2077/",
    });
  });

  it("muestra el total con IVA incluido y su desglose", () => {
    const deal = steamRowToDeal(parseSteamResults(html)[0], steam);
    expect(deal.category).toBe("juegos");
    expect(deal.price).toMatchObject({ total: 59_700, base: 50_168, iva: 9_532, taxLabel: "IVA 19 %" });
    expect(deal.discountPct).toBe(70);
  });

  it("entiende el formato de precio colombiano", () => {
    expect(parseColPrice("COL$ 199.000,00")).toBe(199_000);
    expect(parseColPrice("COL$ 1.299.990,50")).toBe(1_299_990.5);
  });
});

describe("PlayStation Store", () => {
  it("convierte dólares a pesos con la TRM y suma el IVA", () => {
    const deal = psProductToDeal((psFixture as PsProduct[])[0], ps, 4000)!;
    expect(deal.title).toBe("Crash™ Team Racing Nitro-Fueled");
    // US$13.99 × 4.000 = 55.960 + 19 % IVA
    expect(deal.price).toMatchObject({ base: 55_960, iva: 10_632, total: 66_592, sourceCurrency: "USD", fxRate: 4000 });
    expect(deal.referencePrice).toBe(190_352);
    expect(deal.discountPct).toBe(65);
    expect(deal.brand).toBe("PS4");
    expect(deal.url).toBe("https://store.playstation.com/es-co/product/UP0002-CUSA13795_00-CRASHTEAMRACING1");
  });

  it("omite descuentos exclusivos de PS Plus", () => {
    const p = structuredClone((psFixture as PsProduct[])[0]);
    p.price!.isExclusive = true;
    expect(psProductToDeal(p, ps, 4000)).toBeNull();
  });

  it("lee los formatos de precio", () => {
    expect(parsePsPrice("US$49.99")).toEqual({ currency: "USD", amount: 49.99 });
    expect(parsePsPrice("Gratis")).toEqual({ currency: "USD", amount: 0 });
    expect(parsePsPrice(null)).toBeNull();
  });
});

describe("Epic Games", () => {
  const now = new Date("2026-12-01T12:00:00Z").getTime();
  const byTitle = (t: string) => (epicFixture as EpicElement[]).find((e) => e.title.startsWith(t))!;

  it("marca los juegos gratis de la semana", () => {
    const deal = epicElementToDeal(byTitle("Bread and Fred"), epic, now)!;
    expect(deal.price.total).toBe(0);
    expect(deal.price.taxLabel).toBe("Gratis");
    expect(deal.referencePrice).toBe(31_099);
    expect(deal.discountPct).toBe(100);
    expect(deal.badge).toBe("Gratis hasta 3 dic");
    expect(deal.url).toBe("https://store.epicgames.com/es-ES/p/bread-and-fred-1db362");
  });

  it("incluye descuentos vigentes", () => {
    const deal = epicElementToDeal(byTitle("Eternal Threads"), epic, now)!;
    expect(deal.price.total).toBe(8_300); // 8.299,80 redondeado
    expect(deal.discountPct).toBe(80);
    expect(deal.badge).toBe("Oferta hasta 1 dic");
  });

  it("descarta free-to-play y juegos sin descuento", () => {
    expect(epicElementToDeal(byTitle("Firestone"), epic, now)).toBeNull();
    expect(epicElementToDeal(byTitle("Them's Fightin' Herds"), epic, now)).toBeNull();
  });
});
