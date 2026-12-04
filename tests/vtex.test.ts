import { describe, expect, it } from "vitest";
import fixture from "./fixtures/olimpica-portatil.json";
import { STORES } from "@/lib/stores";
import { classify, normalizeVtexProduct, resizeVtexImage, type VtexProduct } from "@/lib/vtex";

const olimpica = STORES.find((s) => s.id === "olimpica")!;
const jumbo = STORES.find((s) => s.id === "jumbo")!;
const tennis = STORES.find((s) => s.id === "tennis")!;

describe("normalizeVtexProduct", () => {
  it("convierte un producto real de Olímpica en un Deal en COP", () => {
    const deal = normalizeVtexProduct(fixture as VtexProduct, olimpica, 4000)!;
    expect(deal).not.toBeNull();
    expect(deal.category).toBe("tecnologia");
    expect(deal.productType).toBe("computador");
    expect(deal.price.total).toBe(1_799_640);
    expect(deal.price.iva).toBe(0); // por debajo de 50 UVT
    expect(deal.referencePrice).toBe(4_999_000);
    expect(deal.discountPct).toBe(64);
    expect(deal.url).toBe(`https://www.olimpica.com/${fixture.linkText}/p`);
  });

  it("descarta productos sin stock", () => {
    const p = structuredClone(fixture) as VtexProduct;
    p.items!.forEach((i) => i.sellers!.forEach((s) => (s.commertialOffer.AvailableQuantity = 0)));
    expect(normalizeVtexProduct(p, olimpica, 4000)).toBeNull();
  });
});

describe("classify", () => {
  const base = { productId: "1", linkText: "x" };
  it("no confunde una nevera con tecnología", () => {
    expect(classify({ ...base, productName: "Nevera Haceb 300L", categories: ["/Electrodomésticos y Tecnología/Neveras/"] }, olimpica)).toBeNull();
  });
  it("separa ropa y tecnología en una tienda mixta", () => {
    expect(classify({ ...base, productName: "Camiseta básica", categories: ["/Moda/Hombre/Camisetas/"] }, jumbo)).toBe("ropa");
    expect(classify({ ...base, productName: "Audífonos JBL", categories: ["/Tecnología/Audio/"] }, jumbo)).toBe("tecnologia");
  });
  it("todo lo de una tienda de ropa es ropa", () => {
    expect(classify({ ...base, productName: "Jean recto", categories: ["/Hombre/"] }, tennis)).toBe("ropa");
  });
  it("una tienda de catálogo completo no depende de sus categorías", () => {
    const garmin = STORES.find((s) => s.id === "garmin")!;
    const challenger = STORES.find((s) => s.id === "challenger")!;
    const reloj = { ...base, productName: "Garmin Forerunner 965", categories: ["/DEPORTES Y EJERCICIO/RELOJES DEPORTIVOS/"] };
    expect(classify(reloj, garmin)).toBe("tecnologia");
    // Sin la opción, "Relojes deportivos" no dice tecnología y se descarta.
    expect(classify(reloj, challenger)).toBeNull();
    // Challenger vende sobre todo cocina: pasan los televisores, no las estufas.
    expect(classify({ ...base, productName: 'TV 50" Challenger 4K', categories: ["/Televisores/4K UHD/"] }, challenger)).toBe("tecnologia");
    expect(classify({ ...base, productName: "Estufa de piso Challenger", categories: ["/Cocina/Estufas/"] }, challenger)).toBeNull();
    expect(classify({ ...base, productName: "Mueble para TV 55 pulgadas", categories: ["/Hogar/Muebles/"] }, olimpica)).toBeNull();
  });
});

it("pide imágenes de 400 px a VTEX", () => {
  expect(resizeVtexImage("https://olimpica.vteximg.com.br/arquivos/ids/2521966/foto.jpg?v=1")).toBe(
    "https://olimpica.vteximg.com.br/arquivos/ids/2521966-400-400/foto.jpg?v=1",
  );
});

describe("vitrina", async () => {
  const { collapseVariants, interleaveByStore } = await import("@/lib/deals");
  const mk = (id: string, storeId: string, title: string, total: number) =>
    ({ id, storeId, title, price: { total } }) as unknown as import("@/lib/types").Deal;

  it("agrupa variantes de color del mismo producto", () => {
    const out = collapseVariants([
      mk("1", "olimpica", "Celular iPhone 12 64Gb Rojo", 899900),
      mk("2", "olimpica", "Celular iPhone 12 64Gb Verde", 899900),
      mk("3", "jumbo", "Celular iPhone 12 64Gb Rojo", 899900),
    ]);
    expect(out.map((d) => d.id)).toEqual(["1", "3"]);
  });

  it("intercala tiendas", () => {
    const out = interleaveByStore([mk("a1", "a", "x", 1), mk("a2", "a", "y", 1), mk("b1", "b", "z", 1)]);
    expect(out.map((d) => d.id)).toEqual(["a1", "b1", "a2"]);
  });
});

it("un sofá 'portátil' no es tecnología", () => {
  const olimpica = STORES.find((s) => s.id === "olimpica")!;
  expect(
    classify({ productId: "1", linkText: "x", productName: "Sofa Inflable Portatil Para Sala", categories: ["/Hogar/Muebles/"] }, olimpica),
  ).toBeNull();
});

describe("matchesQuery", async () => {
  const { matchesQuery } = await import("@/lib/vtex");
  const p = (productName: string, categories: string[] = []) => ({ productId: "1", linkText: "x", productName, categories });
  it("ignora tildes, mayúsculas y plurales", () => {
    expect(matchesQuery(p("Portátil Lenovo IdeaPad"), "portatiles lenovo")).toBe(true);
    expect(matchesQuery(p("Jean recto mujer"), "Jeans")).toBe(true);
  });
  it("descarta resultados que no contienen la búsqueda", () => {
    expect(matchesQuery(p("Datáfono Bold Plus", ["/Tecnología/Pagos/"]), "portatil")).toBe(false);
  });
  it("busca también en la categoría", () => {
    expect(matchesQuery(p("IdeaPad Slim 3", ["/Tecnología/Computadores/Portátiles/"]), "portatil")).toBe(true);
  });
});
