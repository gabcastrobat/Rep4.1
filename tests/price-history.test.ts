import { describe, expect, it } from "vitest";
import { parseAlertInput, parsePrice, suggestedTarget } from "@/lib/alerts";
import type { DueAlert } from "@/lib/alerts";
import { titleQuery } from "@/lib/deals";
import { priceAlertEmail } from "@/lib/email";
import { formatCop, formatDay, insightText } from "@/lib/format";
import { daysBetween, priceInsight, priceKey, type PricePoint } from "@/lib/price-history";
import { breadcrumbs, capitalize, CATEGORY_PAGES, dealsItemList, inTopic, jsonLd, TOPIC_PAGES, topicPage } from "@/lib/seo";
import type { Deal } from "@/lib/types";

const TODAY = "2026-12-20";

/** `n` días antes de hoy. */
const ago = (n: number) => new Date(Date.parse(`${TODAY}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const pts = (...pairs: [number, number][]): PricePoint[] => pairs.map(([d, price]) => ({ day: ago(d), price }));

describe("historial de precios", () => {
  it("la clave lleva siempre la tienda, aunque el id no la traiga", () => {
    expect(priceKey({ id: "falabella:123", storeId: "falabella" })).toBe("falabella:123");
    expect(priceKey({ id: "730", storeId: "steam" })).toBe("steam:730");
    expect(priceKey({ id: "730", storeId: "gog" })).toBe("gog:730");
  });

  it("cuenta días entre fechas", () => {
    expect(daysBetween("2026-12-01", TODAY)).toBe(19);
    expect(daysBetween("2026-02-27", "2026-03-01")).toBe(2);
  });

  it("sin días anteriores no dice nada", () => {
    expect(priceInsight(100_000, [], TODAY)).toBeNull();
    // El precio de hoy no cuenta como historial.
    expect(priceInsight(100_000, [{ day: TODAY, price: 90_000 }], TODAY)).toBeNull();
    expect(priceInsight(0, pts([3, 50_000]), TODAY)).toBeNull();
  });

  it("avisa si hace poco estuvo más barato", () => {
    const r = priceInsight(100_000, pts([20, 120_000], [10, 90_000], [9, 90_000], [2, 100_000]), TODAY);
    // Empate en el más barato: se muestra el más reciente.
    expect(r).toEqual({ kind: "cheaper-before", day: ago(9), price: 90_000 });
    // Menos de un 3 % de diferencia es ruido.
    expect(priceInsight(100_000, pts([10, 98_000], [3, 130_000]), TODAY)?.kind).not.toBe("cheaper-before");
    // Lo de hace más de 30 días ya no cuenta.
    expect(priceInsight(100_000, pts([40, 50_000]), TODAY)).toBeNull();
  });

  it("marca el más bajo solo si bajó y lo seguimos al menos una semana", () => {
    expect(priceInsight(80_000, pts([12, 100_000], [6, 95_000], [1, 100_000]), TODAY)).toEqual({ kind: "lowest", days: 12 });
    // Con menos de 7 días de historial no se presume.
    expect(priceInsight(80_000, pts([5, 100_000], [1, 100_000]), TODAY)).toBeNull();
    // Nunca más de 30 días, aunque haya datos más viejos en la lista.
    expect(priceInsight(80_000, pts([30, 100_000], [1, 100_000]), TODAY)).toEqual({ kind: "lowest", days: 30 });
  });

  it("un precio quieto por semanas delata un 'antes' viejo, solo si la tienda muestra descuento", () => {
    const quiet = Array.from({ length: 15 }, (_, i) => [i + 1, i % 2 ? 100_000 : 101_000] as [number, number]);
    expect(priceInsight(100_000, pts(...quiet), TODAY, true)).toEqual({ kind: "steady", days: 15 });
    expect(priceInsight(100_000, pts(...quiet), TODAY, false)).toBeNull();
    // Pocos días vistos: no alcanza.
    expect(priceInsight(100_000, pts([20, 100_000], [10, 100_000], [1, 100_000]), TODAY, true)).toBeNull();
  });

  it("explica cada caso en la tarjeta", () => {
    expect(formatDay("2026-12-09")).toBe("9 dic");
    expect(insightText({ kind: "lowest", days: 30 })).toEqual({ text: "El precio más bajo en 30 días", tone: "good" });
    expect(insightText({ kind: "cheaper-before", day: "2026-12-09", price: 90_000 })).toEqual({
      text: `Ojo: el 9 dic estuvo a ${formatCop(90_000)}`,
      tone: "warn",
    });
    expect(insightText({ kind: "steady", days: 21 }).tone).toBe("warn");
  });
});

describe("alertas de precio", () => {
  const body = {
    id: "falabella:881",
    storeId: "falabella",
    category: "tecnologia",
    title: "  Portátil Lenovo IdeaPad 5  ",
    url: "https://www.falabella.com.co/falabella-co/product/881/portatil",
    image: "https://media.falabella.com/881.jpg",
    price: 2_799_900,
    target: "$ 2.500.000",
  };

  it("sugiere una meta redonda un 10 % abajo", () => {
    expect(suggestedTarget(2_799_900)).toBe(2_519_000);
    expect(suggestedTarget(2_799_900, 0.2)).toBe(2_239_000);
    expect(suggestedTarget(15_990)).toBe(14_300);
    expect(suggestedTarget(50)).toBe(100);
  });

  it("lee precios como los escribe la gente", () => {
    expect(parsePrice("$ 2.500.000")).toBe(2_500_000);
    expect(parsePrice("2500000")).toBe(2_500_000);
    expect(parsePrice("2.500.000,00")).toBe(2_500_000);
    expect(parsePrice(1500)).toBe(1500);
    expect(parsePrice(15.5)).toBeNaN();
    expect(parsePrice("dos millones")).toBeNaN();
    expect(parsePrice("")).toBeNaN();
  });

  it("acepta una alerta válida", () => {
    const r = parseAlertInput(body);
    expect(r).toEqual({
      ok: true,
      value: {
        dealKey: "falabella:881",
        storeId: "falabella",
        category: "tecnologia",
        title: "Portátil Lenovo IdeaPad 5",
        url: body.url,
        image: body.image,
        price: 2_799_900,
        target: 2_500_000,
      },
    });
    // Los ids sin tienda (Steam) quedan con la tienda adelante.
    const steam = parseAlertInput({ ...body, id: "730", storeId: "steam", category: "juegos", url: "https://store.steampowered.com/app/730" });
    expect(steam.ok && steam.value.dealKey).toBe("steam:730");
  });

  it("rechaza enlaces de otro sitio, metas que no bajan y datos raros", () => {
    const err = (over: object) => {
      const r = parseAlertInput({ ...body, ...over });
      return r.ok ? null : r.error;
    };
    expect(err({ url: "https://phishing.example/falabella" })).toMatch(/enlace/);
    // Enlace de otra tienda conocida: tampoco.
    expect(err({ url: "https://www.gef.co/products/jean" })).toMatch(/enlace/);
    expect(err({ url: "http://www.falabella.com.co/x" })).toMatch(/enlace/);
    expect(err({ target: 2_799_900 })).toMatch(/menor/);
    expect(err({ target: "abc" })).toMatch(/precio/);
    expect(err({ price: 0 })).toMatch(/precio/);
    expect(err({ storeId: "nada" })).toMatch(/Tienda/);
    expect(err({ category: "todo" })).toMatch(/Categoría/);
    expect(err({ title: " " })).toMatch(/nombre/);
    expect(parseAlertInput(null).ok).toBe(false);
    // Una imagen que no es https se descarta, no tumba la alerta.
    const r = parseAlertInput({ ...body, image: 'javascript:alert(1)"' });
    expect(r.ok && r.value.image).toBeUndefined();
  });

  it("arma una búsqueda corta con el nombre del producto", () => {
    expect(titleQuery("Portátil LENOVO IdeaPad 5 14\" Ryzen 7 16GB/512GB")).toBe("portatil lenovo ideapad 5 14 ryzen");
    expect(titleQuery("Jean Mom Fit — Azul Medio")).toBe("jean mom fit azul medio");
  });

  it("el correo escapa el título, cuenta el clic y no se repite el mismo día", () => {
    process.env.SITE_URL = "https://pilas.test";
    const alert: DueAlert = {
      id: 42,
      dealKey: "falabella:881",
      storeId: "falabella",
      storeName: "Falabella",
      category: "tecnologia",
      title: "Portátil <b>Lenovo</b>",
      url: body.url,
      image: body.image,
      createdPrice: 2_799_900,
      target: 2_500_000,
      active: true,
      createdAt: "2026-12-01T10:00:00.000Z",
      email: "ana@example.com",
      name: "Ana Gómez",
      price: 2_449_000,
    };
    const msg = priceAlertEmail(alert, TODAY)!;
    delete process.env.SITE_URL;
    expect(msg.to).toEqual(["ana@example.com"]);
    expect(msg.idempotencyKey).toBe("alerta-precio/42/2026-12-20");
    expect(msg.subject).toContain(formatCop(2_449_000));
    expect(msg.html).toContain("Portátil &lt;b&gt;Lenovo&lt;/b&gt;");
    expect(msg.html).not.toContain("<b>Lenovo</b>");
    expect(msg.html).toContain("¡Pilas, Ana!");
    expect(msg.html).toContain(`https://pilas.test/api/go?${new URLSearchParams({ u: body.url, from: "alerta" })}`.replace(/&/g, "&amp;"));
    expect(msg.html).toContain("https://pilas.test/alertas");
    expect(priceAlertEmail({ ...alert, email: "" }, TODAY)).toBeNull();
  });
});

describe("páginas para buscadores", () => {
  const deal = {
    id: "gef:1",
    title: "Jean </script><script>alert(1)</script>",
    brand: "Gef",
    storeId: "gef",
    storeName: "Gef",
    category: "ropa",
    productType: "ropa",
    url: "https://www.gef.co/products/jean",
    image: "https://cdn.gef.co/jean.jpg",
    price: { base: 42_008, iva: 7_982, ivaRate: 0.19, total: 49_990, taxLabel: "IVA 19%", sourceCurrency: "COP", fxRate: 1 },
    discountPct: 50,
    savings: 49_990,
    suspicious: false,
  } as Deal;

  it("cada tema tiene una URL única y una categoría con página", () => {
    const urls = TOPIC_PAGES.map((t) => `${t.category}/${t.slug}`);
    expect(new Set(urls).size).toBe(urls.length);
    for (const t of TOPIC_PAGES) expect(CATEGORY_PAGES.some((c) => c.category === t.category)).toBe(true);
    for (const s of [...CATEGORY_PAGES.map((c) => c.slug), ...TOPIC_PAGES.map((t) => t.slug)]) expect(s).toMatch(/^[a-z0-9-]+$/);
    expect(topicPage("tecnologia", "portatiles")?.query).toBe("portatil");
    expect(topicPage("ropa", "portatiles")).toBeUndefined();
  });

  it("saca accesorios del tema y respeta las marcas", () => {
    const laptops = topicPage("tecnologia", "portatiles")!;
    expect(inTopic(laptops, "Portátil HP 15 Core i5 16GB")).toBe(true);
    expect(inTopic(laptops, "Parlante Portátil ULT FIELD 5")).toBe(false);
    expect(inTopic(laptops, "Base refrigerante para portátil")).toBe(false);
    expect(inTopic(laptops, "Cargadores para portátil x2")).toBe(false);
    expect(inTopic(topicPage("ropa", "jeans")!, "Jean con funda")).toBe(true);
    expect(capitalize("portátiles")).toBe("Portátiles");
    expect(capitalize("iPhone")).toBe("iPhone");
  });

  it("el JSON-LD no deja cerrar el <script> con un título de tienda", () => {
    const out = jsonLd(dealsItemList([deal], "Jeans"));
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out).itemListElement[0].item).toMatchObject({
      "@type": "Product",
      name: deal.title,
      offers: { price: 49_990, priceCurrency: "COP", seller: { name: "Gef" } },
    });
  });

  it("las migas de pan llevan URLs absolutas solo con dominio", () => {
    const withBase = breadcrumbs("https://pilas.test", [["Inicio", "/"], ["Ropa", "/ofertas/ropa"]]) as { itemListElement: { item?: string }[] };
    expect(withBase.itemListElement[1].item).toBe("https://pilas.test/ofertas/ropa");
    const without = breadcrumbs("", [["Inicio", "/"]]) as { itemListElement: { item?: string }[] };
    expect(without.itemListElement[0].item).toBeUndefined();
  });
});
