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

  it("pide la imagen pequeña al CDN", () => {
    expect(resizeShopifyImage("https://cdn.shopify.com/s/files/a.jpg?v=1")).toBe("https://cdn.shopify.com/s/files/a.jpg?v=1&width=400");
    expect(resizeShopifyImage("//cdn.shopify.com/a.jpg")).toBe("https://cdn.shopify.com/a.jpg?width=400");
    expect(resizeShopifyImage(null)).toBeUndefined();
  });
});
