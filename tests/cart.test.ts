import { describe, expect, it } from "vitest";
import {
  addItem,
  groupByStore,
  isPayableStore,
  itemFromDeal,
  parseCart,
  productRef,
  setQty,
  setVariant,
  shopifyCartUrl,
  shopifyHandle,
  vtexLinkText,
  type CartItem,
} from "@/lib/cart";
import { applyRule } from "@/lib/affiliates";
import { parseOutbound } from "@/lib/outbound";
import type { Deal } from "@/lib/types";

const deal = (over: Partial<Deal>): Deal => ({
  id: "gef:1",
  title: "Jean recto",
  brand: "Gef",
  storeId: "gef",
  storeName: "Gef",
  category: "ropa",
  productType: "ropa",
  url: "https://www.gef.co/products/jean-recto-azul",
  price: { base: 33_605, iva: 6_385, ivaRate: 0.19, total: 39_990, taxLabel: "IVA 19 %", sourceCurrency: "COP", fxRate: 1 },
  referencePrice: 129_990,
  discountPct: 69,
  savings: 90_000,
  suspicious: false,
  ...over,
});

describe("carrito", () => {
  it("identifica el producto en la API de su tienda (Shopify o VTEX)", () => {
    expect(shopifyHandle("https://www.gef.co/products/jean-recto-azul")).toBe("jean-recto-azul");
    expect(shopifyHandle("https://www.olimpica.com/portatil/p")).toBeUndefined();
    expect(vtexLinkText("https://www.studiof.com.co/blusa-halter-natural/p")).toBe("blusa-halter-natural");
    expect(productRef("gef", "https://www.gef.co/products/jean-recto-azul")).toBe("jean-recto-azul");
    expect(productRef("studiof", "https://www.studiof.com.co/blusa-halter-natural/p")).toBe("blusa-halter-natural");
    // Una URL con forma Shopify en una tienda VTEX no cuenta.
    expect(productRef("olimpica", "https://www.olimpica.com/products/x")).toBeUndefined();
    expect(productRef("falabella", "https://www.falabella.com.co/falabella-co/product/1/x/1")).toBeUndefined();
  });

  it("solo se pagan en pilas. las tiendas Shopify y VTEX en pesos", () => {
    expect(isPayableStore("gef")).toBe(true);
    expect(isPayableStore("studiof")).toBe(true);
    expect(isPayableStore("falabella")).toBe(false);
    expect(isPayableStore("homecenter")).toBe(false);
    expect(isPayableStore("no-existe")).toBe(false);
  });

  it("lee carritos viejos con el id de variante como número", () => {
    const old = JSON.stringify([{ ...itemFromDeal(deal({})), variantId: 44065704738995 }]);
    expect(parseCart(old)[0].variantId).toBe("44065704738995");
  });

  it("suma unidades del mismo producto y limita la cantidad", () => {
    let items = addItem([], itemFromDeal(deal({})));
    items = addItem(items, itemFromDeal(deal({})));
    expect(items).toHaveLength(1);
    expect(items[0].qty).toBe(2);
    expect(setQty(items, "gef:1", 50)[0].qty).toBe(10);
    expect(setQty(items, "gef:1", 0)[0].qty).toBe(1);
  });

  it("arma el permalink de Shopify solo cuando todo tiene talla", () => {
    expect(shopifyCartUrl("www.gef.co", [{ variantId: "11", qty: 2 }, { variantId: "22", qty: 1 }])).toBe("https://www.gef.co/cart/11:2,22:1");
    expect(shopifyCartUrl("www.gef.co", [{ variantId: "11", qty: 1 }, { qty: 1 }])).toBeNull();
  });

  it("agrupa por tienda con subtotal, ahorro y checkout", () => {
    let items: CartItem[] = [
      itemFromDeal(deal({})),
      itemFromDeal(deal({ id: "olimpica:9", storeId: "olimpica", storeName: "Olímpica", url: "https://www.olimpica.com/tv/p", referencePrice: undefined })),
    ];
    let [gef, olimpica] = groupByStore(items);
    expect(gef.shopify).toBe(true);
    expect(gef.checkoutUrl).toBeNull();
    expect(gef.savings).toBe(90_000);
    expect(olimpica.shopify).toBe(false);
    expect(olimpica.checkoutUrl).toBeNull();

    items = setVariant(items, "gef:1", { id: "44065704738995", title: "32", available: true, price: 42_990 });
    [gef] = groupByStore(items);
    expect(gef.checkoutUrl).toBe("https://www.gef.co/cart/44065704738995:1");
    expect(gef.total).toBe(42_990);
  });

  it("el checkout pasa por /api/go y recibe el código de afiliado", () => {
    const url = shopifyCartUrl("www.gef.co", [{ variantId: "7", qty: 1 }])!;
    const target = parseOutbound(url)!;
    expect(target.destination.id).toBe("gef");
    expect(applyRule(target.url, { params: { discount: "PILAS10" } }).toString()).toBe("https://www.gef.co/cart/7:1?discount=PILAS10");
  });

  it("ignora carritos guardados dañados o de tiendas que ya no existen", () => {
    expect(parseCart("no es json")).toEqual([]);
    expect(parseCart(JSON.stringify({ a: 1 }))).toEqual([]);
    const ok = itemFromDeal(deal({}));
    const parsed = parseCart(JSON.stringify([ok, { ...ok, id: "x", storeId: "tienda-borrada" }, { id: 3 }]));
    expect(parsed.map((x) => x.id)).toEqual(["gef:1"]);
  });
});
