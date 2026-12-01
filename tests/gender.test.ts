import { describe, expect, it } from "vitest";
import { detectGender, matchesGender } from "@/lib/gender";
import { classify } from "@/lib/vtex";
import { storeById } from "@/lib/stores";

describe("detectGender", () => {
  it("lee la categoría de la tienda", () => {
    expect(detectGender("Camisa clásica", ["/Ropa Mujer/Camisas/"])).toBe("mujer");
    expect(detectGender("Polo piqué", ["/Ropa Hombre/Polos/"])).toBe("hombre");
    expect(detectGender("Jean recto", ["/HOMBRE/Ropa/Jeans/"])).toBe("hombre");
    expect(detectGender("Camiseta estampada", ["/KIDS/Niña/Camisetas/"])).toBe("ninos");
    expect(detectGender("Correa Ross", ["/bambino/Niño Junior/"])).toBe("ninos");
    expect(detectGender("Brasier", ["/Chicas/Ropa interior/"])).toBe("mujer");
  });

  it("usa el nombre cuando la categoría no dice nada", () => {
    expect(detectGender("Jean De Mujer Skinny", [])).toBe("mujer");
    expect(detectGender("Camisa Hombre Manga Larga", ["/Ropa/Camisas/"])).toBe("hombre");
    expect(detectGender("Gorra unisex", [])).toBe("unisex");
  });

  it("cae al público de la marca y si no hay pistas no adivina", () => {
    expect(detectGender("Blusa halter", ["/Ropa/Camisas y blusas/"], "mujer")).toBe("mujer");
    expect(detectGender("Bolso de cuero", ["/Accesorios/"])).toBeUndefined();
    expect(detectGender("Panty amarre lateral con punteras", [])).toBe("mujer");
  });

  it("no confunde palabras que contienen 'men'", () => {
    expect(detectGender("Chaqueta menta", [])).toBeUndefined();
  });
});

describe("matchesGender", () => {
  it("lo unisex aparece en Hombre y en Mujer, no en Niños", () => {
    expect(matchesGender("unisex", "hombre")).toBe(true);
    expect(matchesGender("unisex", "mujer")).toBe(true);
    expect(matchesGender("unisex", "ninos")).toBe(false);
    expect(matchesGender(undefined, "todos")).toBe(true);
    expect(matchesGender(undefined, "mujer")).toBe(false);
  });
});

it("Lili Pink: perfumes y maquillaje no cuentan como ropa", () => {
  const lili = storeById("lilipink")!;
  const base = { productId: "1", linkText: "x", productName: "Splash corporal" };
  expect(classify({ ...base, categories: ["/Bienestar y Belleza/Perfumes y Splash/"] }, lili)).toBeNull();
  expect(classify({ ...base, productName: "Pijama", categories: ["/Chicas/Pijamas/"] }, lili)).toBe("ropa");
});
