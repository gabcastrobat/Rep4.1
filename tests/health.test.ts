import { afterEach, describe, expect, it, vi } from "vitest";
import { healthAlertEmail } from "@/lib/email";
import { bogotaDay, failingStores, lastDays, type HealthRow } from "@/lib/health";

afterEach(() => vi.unstubAllEnvs());

const row = (day: string, storeId: string, ok: boolean, count: number, error?: string): HealthRow => ({ day, storeId, ok, count, error });

describe("salud de las tiendas", () => {
  it("el día es el de Colombia, no el de UTC", () => {
    // 3 a. m. UTC del 18 = 10 p. m. del 17 en Bogotá.
    expect(bogotaDay(new Date("2026-12-18T03:00:00Z"))).toBe("2026-12-17");
    expect(bogotaDay(new Date("2026-12-18T11:00:00Z"))).toBe("2026-12-18");
  });

  it("cuenta los días hacia atrás, cruzando meses", () => {
    expect(lastDays("2026-03-01", 3)).toEqual(["2026-03-01", "2026-02-28", "2026-02-27"]);
  });

  it("alerta solo si la tienda falla o trae 0 todos los días seguidos", () => {
    const rows = [
      row("2026-12-17", "gef", false, 0, "HTTP 403"),
      row("2026-12-16", "gef", true, 0),
      row("2026-12-17", "steam", false, 0),
      row("2026-12-16", "steam", true, 40), // ayer estuvo bien: no alerta todavía
      row("2026-12-17", "jumbo", true, 120),
      row("2026-12-16", "jumbo", true, 0),
      row("2026-12-17", "epic", false, 0), // sin dato de ayer (el job no corrió): no alerta
    ];
    expect(failingStores(rows, "2026-12-17")).toEqual([{ storeId: "gef", storeName: "Gef", error: "HTTP 403" }]);
    expect(failingStores(rows, "2026-12-17", 1).map((s) => s.storeId).sort()).toEqual(["epic", "gef", "steam"]);
  });

  it("el correo de alerta lista las tiendas y no se repite el mismo día", () => {
    vi.stubEnv("ADMIN_EMAILS", "yo@pilas.co");
    vi.stubEnv("SITE_URL", "https://pilas.co");
    const msg = healthAlertEmail([{ storeId: "gef", storeName: "Gef", error: "HTTP <403>" }], "2026-12-17", 2)!;
    expect(msg.to).toEqual(["yo@pilas.co"]);
    expect(msg.subject).toBe("Una tienda no responde: Gef");
    expect(msg.idempotencyKey).toBe("salud-tiendas/2026-12-17");
    expect(msg.html).toContain("HTTP &lt;403&gt;");
    expect(msg.html).toContain("https://pilas.co/admin/salud");
    expect(msg.text).toContain("- Gef (gef): HTTP <403>\n");
    expect(healthAlertEmail([], "2026-12-17", 2)).toBeNull();
    vi.stubEnv("ADMIN_EMAILS", "");
    expect(healthAlertEmail([{ storeId: "gef", storeName: "Gef" }], "2026-12-17", 2)).toBeNull();
  });
});
