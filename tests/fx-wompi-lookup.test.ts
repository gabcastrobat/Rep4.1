import { afterEach, describe, expect, it, vi } from "vitest";
import { loadUsdCop } from "@/lib/fx";
import { fetchTransaction, wompiConfig } from "@/lib/wompi";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("consulta de transacciones en Wompi", () => {
  const tx = { id: "123-1-1", reference: "PIL-A", status: "APPROVED", amount_in_cents: 100, currency: "COP" };

  it("manda la llave privada: sin ella Wompi responde 404", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: tx }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const got = await fetchTransaction({ apiBase: "https://sandbox.wompi.co/v1", privateKey: "prv_test_abc" }, "123-1-1");
    expect(got).toMatchObject({ id: "123-1-1", status: "APPROVED" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://sandbox.wompi.co/v1/transactions/123-1-1");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer prv_test_abc");
  });

  it("sin llave privada ni lo intenta", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchTransaction({ apiBase: "https://sandbox.wompi.co/v1" }, "123-1-1")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ignora una llave privada de otro ambiente", () => {
    vi.stubEnv("WOMPI_PUBLIC_KEY", "pub_prod_x");
    vi.stubEnv("WOMPI_INTEGRITY_SECRET", "prod_integrity_x");
    vi.stubEnv("WOMPI_EVENTS_SECRET", "prod_events_x");
    vi.stubEnv("WOMPI_PRIVATE_KEY", "prv_test_x");
    expect(wompiConfig()?.privateKey).toBeUndefined();
    vi.stubEnv("WOMPI_PRIVATE_KEY", "prv_prod_x");
    expect(wompiConfig()).toMatchObject({ privateKey: "prv_prod_x", test: false, apiBase: "https://production.wompi.co/v1" });
  });
});

describe("TRM", () => {
  it("usa la tasa en vivo cuando hay", async () => {
    const live = { usdCop: 3_950.5, source: "TRM (Superfinanciera)" as const, date: "2026-12-17" };
    expect(await loadUsdCop(async () => live)).toEqual(live);
  });

  it("sin proveedores ni base de datos, cae al respaldo fijo y lo avisa en el log", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadUsdCop(async () => null)).toMatchObject({ usdCop: 4000, source: "Respaldo" });
    expect(warn).toHaveBeenCalled();
  });
});
