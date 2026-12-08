import { describe, expect, it } from "vitest";
import { fetchVariants, shopifyVariants, vtexVariants } from "@/lib/variants";

describe("variantes en vivo", () => {
  it("Shopify: precio en centavos y 'Default Title' como única", () => {
    const v = shopifyVariants({
      title: "Jean",
      options: [{ name: "Talla" }],
      variants: [
        { id: 1, title: "32", available: true, price: 3_999_000 },
        { id: 2, title: "34", available: false, price: 3_999_000 },
      ],
    });
    expect(v).toEqual({
      title: "Jean",
      option: "Talla",
      variants: [
        { id: "1", title: "32", available: true, price: 39_990 },
        { id: "2", title: "34", available: false, price: 39_990 },
      ],
    });
    expect(shopifyVariants({ title: "Gorra", variants: [{ id: 3, title: "Default Title", available: true, price: 100 }] }).variants[0].title).toBe("Única");
  });

  it("VTEX: talla sin el nombre del producto y la oferta más barata disponible", () => {
    const v = vtexVariants({
      productName: "Blusa halter",
      items: [
        {
          itemId: "301",
          name: "Blusa halter m natural",
          sellers: [
            { sellerId: "1", commertialOffer: { Price: 99_900, AvailableQuantity: 3 } },
            { sellerId: "2", commertialOffer: { Price: 89_900, AvailableQuantity: 0 } },
          ],
        },
        { itemId: "302", name: "Blusa halter s natural", sellers: [{ sellerId: "1", commertialOffer: { Price: 99_900, AvailableQuantity: 0 } }] },
      ],
    });
    expect(v.variants).toEqual([
      { id: "301", title: "m natural", available: true, price: 99_900 },
      { id: "302", title: "s natural", available: false, price: 99_900 },
    ]);
  });

  it("no consulta URLs de otro dominio ni tiendas que no son Shopify/VTEX", async () => {
    await expect(fetchVariants("gef", "https://evil.example/products/x")).rejects.toMatchObject({ status: 400 });
    await expect(fetchVariants("gef", "http://www.gef.co/products/x")).rejects.toMatchObject({ status: 400 });
    await expect(fetchVariants("falabella", "https://www.falabella.com.co/x")).rejects.toMatchObject({ status: 400 });
  });
});
