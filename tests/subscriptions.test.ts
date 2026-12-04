import { describe, expect, it } from "vitest";
import {
  SUBSCRIPTIONS,
  activeOffers,
  isOfferActive,
  perPerson,
  planBreakdown,
  todayInBogota,
  withUsdPrices,
} from "@/lib/subscriptions";

const spotify = SUBSCRIPTIONS.find((s) => s.id === "spotify")!;
const familiar = spotify.plans.find((p) => p.name === "Premium Familiar")!;

describe("suscripciones", () => {
  it("divide el plan familiar entre todas las cuentas", () => {
    expect(perPerson(familiar)).toBe(5_083); // 30.500 / 6
    expect(perPerson({ name: "x", priceCop: null, members: 6 })).toBeNull();
  });

  it("desglosa el IVA incluido en el precio publicado", () => {
    expect(planBreakdown(familiar)).toMatchObject({ total: 30_500, base: 25_630, iva: 4_870, taxLabel: "IVA 19 %" });
  });

  it("oculta ofertas vencidas", () => {
    expect(isOfferActive({ label: "x", until: "2026-11-30" }, "2026-12-01")).toBe(false);
    expect(isOfferActive({ label: "x", until: "2026-12-31" }, "2026-12-01")).toBe(true);
    expect(isOfferActive({ label: "x" }, "2030-01-01")).toBe(true);
    const ids = activeOffers("2026-12-01").map((o) => o.service.id);
    expect(ids).not.toContain("max"); // el Black Friday de HBO Max terminó el 30 nov
    expect(ids).toContain("spotify");
  });

  it("usa la fecha de Colombia, no la UTC", () => {
    expect(todayInBogota(new Date("2026-12-01T03:00:00Z"))).toBe("2026-11-30");
  });

  it("todos los datos traen fuente, fecha y enlace oficial", () => {
    for (const s of SUBSCRIPTIONS) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.source.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(s.plans.length).toBeGreaterThan(0);
    }
  });

  it("pasa a pesos los planes de IA que cobran en dólares, con IVA", () => {
    const claude = withUsdPrices(4_000).find((s) => s.id === "claude")!;
    const pro = claude.plans.find((p) => p.name === "Pro")!;
    expect(pro.priceCop).toBe(95_200); // US$20 × 4.000 + 19 %
    expect(planBreakdown(pro)).toMatchObject({ base: 80_000, iva: 15_200, total: 95_200 });
    // Los que ya tienen precio en pesos no cambian.
    const google = withUsdPrices(4_000).find((s) => s.id === "googleai")!;
    expect(google.plans.find((p) => p.name === "AI Pro")!.priceCop).toBe(79_000);
    // Sin TRM no se inventa precio.
    expect(SUBSCRIPTIONS.find((s) => s.id === "claude")!.plans[0].priceCop).toBeNull();
  });
});
