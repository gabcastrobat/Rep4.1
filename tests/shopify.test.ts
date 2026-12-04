import { describe, expect, it } from "vitest";
import catalog from "./fixtures/shopify-products.json";
import suggest from "./fixtures/shopify-suggest.json";
import {
  fromCatalog,
  fromSuggest,
  resizeShopifyImage,
  shopifyItemToDeal,
  type ShopifyCatalogProduct,
  type ShopifySuggestProduct,
} from "@/lib/shopify";
import { storeById } from "@/lib/stores";

const gef = storeById("gef")!;
const babyfresh = storeById("babyfresh")!;
const maccenter = storeById("maccenter")!;
const s = suggest as Record<string, ShopifySuggestProduct[]>;

const deal = (p: ShopifySuggestProduct, store = gef) => shopifyItemToDeal(fromSuggest(p)!, store)!;

describe("Shopify", () => {
  it("lee precio actual y precio antes de la búsqueda predictiva", () => {
    const d = deal(s.gef[1]); // Camisa manga larga oversize habana mujer
    expect(d.price.total).toBe(49_990);
    expect(d.price.ivaRate).toBe(0.19);
    expect(d.referencePrice).toBe(179_990);
    expect(d.discountPct).toBe(72);
    expect(d.savings).toBe(130_000);
    expect(d.url).toBe("https://www.gef.co/products/" + s.gef[1].handle);
    expect(d.category).toBe("ropa");
  });

  it("sin rebaja no inventa descuento", () => {
    const d = deal(s.gef[0]);
    expect(d.referencePrice).toBeUndefined();
    expect(d.discountPct).toBe(0);
  });

  it("usa el tipo de producto para saber para quién es", () => {
    expect(deal(s.gef[0]).gender).toBe("hombre");
    expect(deal(s.gef[1]).gender).toBe("mujer");
    expect(deal(s.babyfresh[0], babyfresh).gender).toBe("ninos"); // "Bebé Unisex"
    expect(deal(s.babyfresh[1], babyfresh).gender).toBe("ninos"); // "Niña Pequeña"
  });

  it("aplica la exclusión de IVA a un MacBook bajo 50 UVT", () => {
    const cheap = deal(s.maccenter[1], maccenter); // MacBook Neo $2.599.000
    expect(cheap.productType).toBe("computador");
    expect(cheap.price.iva).toBe(0);
    expect(cheap.price.total).toBe(2_599_000);

    const pro = deal(s.maccenter[0], maccenter); // MacBook Pro $10.349.000
    expect(pro.productType).toBe("computador");
    expect(pro.price.ivaRate).toBe(0.19);
    expect(pro.gender).toBeUndefined();
  });

  it("descarta lo agotado", () => {
    expect(fromSuggest({ ...s.gef[0], available: false })).toBeNull();
  });

  it("del catálogo toma la variante disponible más barata", () => {
    const [onSale, regular] = catalog as ShopifyCatalogProduct[];
    const d = shopifyItemToDeal(fromCatalog(onSale)!, gef)!;
    expect(d.price.total).toBe(24_990);
    expect(d.referencePrice).toBe(39_990);
    expect(d.discountPct).toBe(37);

    const r = shopifyItemToDeal(fromCatalog(regular)!, gef)!;
    expect(r.discountPct).toBe(0);

    const soldOut = { ...regular, variants: regular.variants!.map((v) => ({ ...v, available: false })) };
    expect(fromCatalog(soldOut)).toBeNull();
  });

  it("usa las etiquetas cuando ni el tipo ni el nombre dicen para quién es", () => {
    const aguabendita = storeById("aguabendita")!;
    const [camisa, bikini] = s.aguabendita;
    expect(deal(camisa, aguabendita).gender).toBe("hombre"); // "Camisa James", etiqueta "Hombre"
    expect(deal(bikini, aguabendita).gender).toBe("mujer"); // etiqueta "Mujer"
    expect(deal(camisa, aguabendita).discountPct).toBe(70); // $390.000 → $117.000
  });

  it("muestra la marca de la tienda en vez de un vendor sucio", () => {
    const d = deal(s.hushpuppies[0], storeById("hushpuppies")!);
    expect(s.hushpuppies[0].vendor).toBe("Hush Puppies Colombia Walk Happy");
    expect(d.brand).toBe("Hush Puppies");
    expect(d.gender).toBe("hombre"); // sin tipo: sale de la etiqueta
    expect(deal(s.aguabendita[0], storeById("aguabendita")!).brand).toBe("Agua Bendita"); // vendor = colección
    expect(deal(s.gef[0]).brand).toBe("Gef"); // sin marca fija se usa el vendor
  });

  it("un precio antes en 0 no es descuento, y la marca de un solo público llena el vacío", () => {
    const d = deal(s.dulzamara[0], storeById("dulzamara")!); // VESTIDO EBANO, compare_at 0.00
    expect(d.price.total).toBe(269_000);
    expect(d.referencePrice).toBeUndefined();
    expect(d.discountPct).toBe(0);
    expect(d.gender).toBe("mujer");
  });

  it("pide la imagen pequeña al CDN", () => {
    expect(resizeShopifyImage("https://cdn.shopify.com/s/files/a.jpg?v=1")).toBe("https://cdn.shopify.com/s/files/a.jpg?v=1&width=400");
    expect(resizeShopifyImage("//cdn.shopify.com/a.jpg")).toBe("https://cdn.shopify.com/a.jpg?width=400");
    expect(resizeShopifyImage(null)).toBeUndefined();
  });
});
