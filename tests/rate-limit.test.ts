import { describe, expect, it } from "vitest";
import { clientIp, MemoryLimiter, rateLimit, tooManyRequests } from "@/lib/rate-limit";

const rule = { bucket: "t", limit: 3, windowSec: 60 };

describe("límite de peticiones", () => {
  it("deja pasar hasta el límite y frena el resto de la ventana", () => {
    const m = new MemoryLimiter();
    const t0 = 1_000_000;
    expect([1, 2, 3].map(() => m.hit("a", rule, t0).ok)).toEqual([true, true, true]);
    const blocked = m.hit("a", rule, t0 + 15_000);
    expect(blocked).toEqual({ ok: false, retryAfter: 45 });
    // Otra persona no se ve afectada.
    expect(m.hit("b", rule, t0 + 15_000).ok).toBe(true);
    // Nueva ventana.
    expect(m.hit("a", rule, t0 + 60_000).ok).toBe(true);
  });

  it("no crece sin tope en memoria", () => {
    const m = new MemoryLimiter(2);
    m.hit("a", rule, 0);
    m.hit("b", rule, 0);
    // "a" y "b" vencieron: se limpian para dar espacio a "c".
    expect(m.hit("c", rule, 120_000).ok).toBe(true);
    expect(m.hit("a", rule, 120_000).ok).toBe(true);
  });

  it("sin base de datos cuenta en memoria", async () => {
    const r = { bucket: "solo-memoria", limit: 1, windowSec: 60 };
    expect((await rateLimit(r, "9.9.9.9")).ok).toBe(true);
    expect((await rateLimit(r, "9.9.9.9")).ok).toBe(false);
  });

  it("toma la IP del cliente de las cabeceras de Vercel", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 10.0.0.1" }))).toBe("1.1.1.1");
    expect(clientIp(new Headers({ "x-real-ip": "2.2.2.2", "x-forwarded-for": "1.1.1.1" }))).toBe("2.2.2.2");
    expect(clientIp(new Headers())).toBe("desconocida");
  });

  it("el 429 dice cuándo reintentar y no se cachea", async () => {
    const res = tooManyRequests({ ok: false, retryAfter: 12 });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("12");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await res.json()).error).toContain("12 s");
  });
});
