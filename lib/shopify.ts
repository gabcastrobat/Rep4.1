import { detectGender } from "./gender";
import type { StoreConfig } from "./stores";
import { computeTax, detectProductType } from "./tax";
import type { Deal } from "./types";

const UA = "Mozilla/5.0 (compatible; PilasOfertas/1.0; +https://vercel.app)";

/** Producto de /search/suggest.json (búsqueda predictiva de Shopify: máximo 10 resultados). */
export interface ShopifySuggestProduct {
  id: number;
  title: string;
  handle: string;
  vendor?: string;
  /** Tipo de producto de la tienda: en Gef y Baby Fresh dice para quién es ("Mujer", "Niña Pequeña"). */
  type?: string;
  tags?: string[];
  available: boolean;
  /** Precio más bajo entre las variantes, en la moneda de la tienda: "69990.00". */
  price: string;
  /** Precio "antes" más alto entre las variantes. Igual a `price` si no hay rebaja. */
  compare_at_price_max?: string | null;
  image?: string | null;
}

/** Producto de /products.json (catálogo completo, hasta 250 por página). */
export interface ShopifyCatalogProduct {
  id: number;
  title: string;
  handle: string;
  vendor?: string;
  product_type?: string;
  tags?: string[];
  images?: { src: string }[];
  variants?: { id: number; price: string; compare_at_price?: string | null; available?: boolean }[];
}

/** Forma común de los dos endpoints. */
interface ShopifyItem {
  id: number;
  title: string;
  handle: string;
  vendor: string;
  type: string;
  tags: string[];
  price: number;
  compareAt: number;
  image?: string;
}

const num = (s: string | null | undefined) => {
  const n = Number(s ?? "");
  return Number.isFinite(n) ? n : 0;
};

/** El CDN de Shopify redimensiona con ?width=. */
export function resizeShopifyImage(url: string | null | undefined, width = 400): string | undefined {
  if (!url) return undefined;
  const https = url.replace(/^\/\//, "https://").replace(/^http:\/\//, "https://");
  return https.includes("cdn.shopify.com") ? `${https}${https.includes("?") ? "&" : "?"}width=${width}` : https;
}

export function fromSuggest(p: ShopifySuggestProduct): ShopifyItem | null {
  if (!p.available) return null;
  return {
    id: p.id,
    title: p.title,
    handle: p.handle,
    vendor: p.vendor ?? "",
    type: p.type ?? "",
    tags: p.tags ?? [],
    price: num(p.price),
    compareAt: num(p.compare_at_price_max),
    image: p.image ?? undefined,
  };
}

/** Del catálogo se toma la variante disponible más barata y su propio precio "antes". */
export function fromCatalog(p: ShopifyCatalogProduct): ShopifyItem | null {
  const variants = (p.variants ?? []).filter((v) => v.available !== false && num(v.price) > 0);
  if (!variants.length) return null;
  const cheapest = variants.reduce((a, b) => (num(b.price) < num(a.price) ? b : a));
  return {
    id: p.id,
    title: p.title,
    handle: p.handle,
    vendor: p.vendor ?? "",
    type: p.product_type ?? "",
    tags: p.tags ?? [],
    price: num(cheapest.price),
    compareAt: num(cheapest.compare_at_price),
    image: p.images?.[0]?.src,
  };
}

/** Etiquetas que dicen para quién es la prenda ("Hombre", "Mujer", "Niños"). */
const GENDER_TAG = /\b(mujer(es)?|hombres?|ni[ñn][oa]s?|beb[eé]s?|unisex|kids|dama|caballero)\b/i;

/**
 * Para quién es: primero el tipo de producto ("Mujer", "Niña Pequeña"), luego el nombre
 * ("Pantaloneta para Hombre"), luego las etiquetas (Agua Bendita marca "Hombre" en la "Camisa James")
 * y por último el público de la marca.
 */
export function shopifyGender(item: Pick<ShopifyItem, "title" | "type" | "tags">, store: StoreConfig) {
  const tagHint = item.tags.filter((t) => GENDER_TAG.test(t)).join(" ");
  const fromTags = tagHint ? detectGender("", [tagHint]) : undefined;
  return detectGender(item.title, item.type ? [item.type] : [], fromTags ?? store.defaultGender);
}

/** Convierte un producto de Shopify en Deal. Cada tienda Shopify vende una sola categoría. */
export function shopifyItemToDeal(item: ShopifyItem, store: StoreConfig, fxToCop = 1): Deal | null {
  if (!(item.price > 0)) return null;
  const category = store.categories[0];
  // El tipo de producto funciona como categoría: "Mac", "iPhone", "Mujer", "Bebé Unisex".
  const path = item.type ? [`/${category}/${item.type}/`] : [];
  const productType = detectProductType(item.title, path, category);
  const price = computeTax({
    amount: item.price,
    currency: store.currency,
    fxToCop,
    includesTax: store.pricesIncludeTax,
    productType,
  });

  const ratio = price.total / (item.price * price.fxRate);
  const referencePrice = item.compareAt > item.price ? Math.round(item.compareAt * price.fxRate * ratio) : undefined;
  const savings = referencePrice ? referencePrice - price.total : 0;
  const discountPct = referencePrice ? Math.floor((savings / referencePrice) * 100) : 0;

  return {
    id: `${store.id}:${item.id}`,
    title: item.title.trim(),
    // Algunas tiendas llenan "vendor" con otra cosa ("columbiaco", el nombre de la colección).
    brand: store.brand ?? item.vendor.trim(),
    storeId: store.id,
    storeName: store.name,
    category,
    productType,
    url: `https://${store.host}/products/${item.handle}`,
    image: resizeShopifyImage(item.image),
    price,
    referencePrice,
    discountPct,
    savings,
    suspicious: discountPct > 80,
    gender: category === "ropa" ? shopifyGender(item, store) : undefined,
  };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": UA },
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Búsqueda predictiva: lo mismo que sale al escribir en el buscador de la tienda. */
export async function fetchShopifySearch(store: StoreConfig, query: string): Promise<ShopifySuggestProduct[]> {
  const url =
    `https://${store.host}/search/suggest.json?q=${encodeURIComponent(query)}` +
    "&resources%5Btype%5D=product&resources%5Blimit%5D=10";
  const data = (await getJson(url)) as { resources?: { results?: { products?: ShopifySuggestProduct[] } } };
  const products = data.resources?.results?.products;
  if (!Array.isArray(products)) throw new Error("Respuesta inesperada");
  return products;
}

/** Catálogo publicado (lo más reciente primero), para armar la vitrina del día. */
export async function fetchShopifyCatalog(store: StoreConfig, limit = 250): Promise<ShopifyCatalogProduct[]> {
  const data = (await getJson(`https://${store.host}/products.json?limit=${Math.min(limit, 250)}`)) as {
    products?: ShopifyCatalogProduct[];
  };
  if (!Array.isArray(data.products)) throw new Error("Respuesta inesperada");
  return data.products;
}
