import { describe, expect, it } from "vitest";
import { STORES } from "@/lib/stores";
import { computeTax, detectProductType } from "@/lib/tax";
import { classify, isBookPath, normalizeVtexProduct, type VtexProduct } from "@/lib/vtex";

const panamericana = STORES.find((s) => s.id === "panamericana")!;
const jumbo = STORES.find((s) => s.id === "jumbo")!;
const olimpica = STORES.find((s) => s.id === "olimpica")!;
const base: VtexProduct = { productId: "1", productName: "x", linkText: "x" };

describe("libros", () => {
  it("reconoce la sección de libros de Panamericana y de Jumbo", () => {
    expect(isBookPath("/Libros/Literatura/Literatura universal/")).toBe(true);
    expect(isBookPath("/Libros Y Papelería/Libros/Infantil/")).toBe(true);
    expect(classify({ ...base, productName: "Los miserables", categories: ["/Libros/Literatura/"] }, panamericana)).toBe("libros");
    expect(classify({ ...base, productName: "Unidos", categories: ["/Libros Y Papelería/Libros/Infantil/"] }, jumbo)).toBe("libros");
  });

  it("un libro de tecnología sigue siendo libro", () => {
    expect(classify({ ...base, productName: "Python para todos", categories: ["/Libros/Tecnología/Programación/"] }, panamericana)).toBe("libros");
  });

  it("descarta láminas, álbumes, periódicos y papelería", () => {
    expect(classify({ ...base, productName: "Sobre x 5 láminas", categories: ["/Libros/Coleccionables/"] }, panamericana)).toBeNull();
    expect(classify({ ...base, productName: "El Espectador", categories: ["/Libros Y Papelería/Libros/Revistas Y Periódicos/"] }, jumbo)).toBeNull();
    expect(classify({ ...base, productName: "Cuaderno", categories: ["/Libros Y Papelería/Papelería/Cuadernos/"] }, jumbo)).toBeNull();
  });

  it("una tienda sin sección de libros no los clasifica", () => {
    expect(classify({ ...base, productName: "Cien años de soledad", categories: ["/Libros/Literatura/"] }, olimpica)).toBeNull();
  });

  it("los libros quedan exentos de IVA", () => {
    expect(detectProductType("Los miserables", ["/Libros/"], "libros")).toBe("libro");
    const r = computeTax({ amount: 79_200, currency: "COP", fxToCop: 1, includesTax: true, productType: "libro" });
    expect(r.total).toBe(79_200);
    expect(r.base).toBe(79_200);
    expect(r.iva).toBe(0);
    expect(r.taxLabel).toBe("Exento de IVA");
  });

  it("normaliza un libro rebajado de Panamericana", () => {
    const p: VtexProduct = {
      productId: "9",
      productName: "Los miserables",
      brand: "Edimat",
      linkText: "los-miserables",
      categories: ["/Libros/Literatura/Literatura universal/", "/Libros/Literatura/"],
      items: [{ itemId: "9", sellers: [{ sellerId: "1", commertialOffer: { Price: 79_200, ListPrice: 99_000, PriceWithoutDiscount: 99_000, AvailableQuantity: 10 } }] }],
    };
    const d = normalizeVtexProduct(p, panamericana, 4000)!;
    expect(d.category).toBe("libros");
    expect(d.discountPct).toBe(20);
    expect(d.savings).toBe(19_800);
    expect(d.gender).toBeUndefined();
  });
});

describe("Librería Nacional", () => {
  const ln = STORES.find((s) => s.id === "librerianacional")!;

  it("es una librería VTEX con su sección de libros", () => {
    expect(ln.kind).toBe("vtex");
    expect(ln.categories).toEqual(["libros"]);
    expect(ln.catalogPaths?.libros).toBe("libros");
  });

  it("clasifica sus libros y deja por fuera los bonos", () => {
    expect(classify({ ...base, productName: "Vigilar y castigar", categories: ["/Libros/No Ficción/Filosofía/"] }, ln)).toBe("libros");
    expect(classify({ ...base, productName: "Bono de regalo", categories: ["/Bonos/"] }, ln)).toBeNull();
  });
});
