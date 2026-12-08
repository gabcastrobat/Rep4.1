import { productRef, type CartVariant } from "./cart";
import { storeById, type StoreConfig } from "./stores";

const UA = "Mozilla/5.0 (compatible; PilasOfertas/1.0; +https://vercel.app)";

export interface ProductVariants {
  title: string;
  /** Cómo llama la tienda a la opción: "Talla", "Color / Talla"… */
  option: string;
  variants: CartVariant[];
}

export class VariantsError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": UA },
    signal: AbortSignal.timeout(8000),
    // Precio y stock tienen que estar al día: se cobra con ellos.
    cache: "no-store",
  });
  if (res.status === 404) throw new VariantsError("La tienda ya no tiene este producto", 404);
  if (!res.ok) throw new VariantsError(`La tienda respondió HTTP ${res.status}`);
  return res.json();
}

interface ShopifyJsProduct {
  title: string;
  options?: { name: string }[];
  /** `price` en centavos: 3999000 = $39.990. */
  variants: { id: number; title: string; available: boolean; price: number }[];
}

/** `/products/<handle>.js`: la misma API que usa la página de producto de la tienda. */
export function shopifyVariants(p: ShopifyJsProduct): ProductVariants {
  return {
    title: p.title,
    option: p.options?.map((o) => o.name).join(" / ") || "Opción",
    variants: p.variants.map((v) => ({
      id: String(v.id),
      // Shopify llama "Default Title" a la única variante de un producto sin tallas.
      title: v.title === "Default Title" ? "Única" : v.title,
      available: !!v.available,
      price: Math.round(v.price / 100),
    })),
  };
}

interface VtexProductBySlug {
  productName: string;
  items?: {
    itemId: string;
    name: string;
    sellers?: { sellerId: string; commertialOffer: { Price: number; Tax?: number; AvailableQuantity: number } }[];
  }[];
}

/** El SKU de VTEX repite el nombre del producto ("Blusa halter m natural"): se deja solo lo que cambia. */
function skuLabel(productName: string, skuName: string): string {
  const name = skuName.trim();
  const rest = name.toLowerCase().startsWith(productName.trim().toLowerCase()) ? name.slice(productName.trim().length).trim() : "";
  return rest ? rest.replace(/^[-–·,]\s*/, "") : name || "Única";
}

/** `/api/catalog_system/pub/products/search/<linkText>/p`: el producto con todos sus SKU. */
export function vtexVariants(p: VtexProductBySlug): ProductVariants {
  const items = p.items ?? [];
  return {
    title: p.productName,
    option: "Talla / color",
    variants: items.map((it) => {
      const offers = (it.sellers ?? []).map((s) => s.commertialOffer).filter((o) => o && o.Price > 0);
      const available = offers.filter((o) => o.AvailableQuantity > 0);
      const best = (available.length ? available : offers).reduce<(typeof offers)[number] | undefined>(
        (a, b) => (!a || b.Price < a.Price ? b : a),
        undefined,
      );
      return {
        id: it.itemId,
        title: items.length === 1 ? "Única" : skuLabel(p.productName, it.name),
        available: available.length > 0,
        // Las tiendas VTEX publican el precio con IVA; si cobran impuesto aparte, va en `Tax`.
        price: best ? Math.round(best.Price + (best.Tax ?? 0)) : 0,
      };
    }),
  };
}

function hostMatches(store: StoreConfig, url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.toLowerCase() === store.host.toLowerCase();
  } catch {
    return false;
  }
}

/** Tallas, disponibilidad y precio en vivo de un producto de una tienda Shopify o VTEX. */
export async function fetchVariants(storeId: string, url: string): Promise<ProductVariants> {
  const store = storeById(storeId);
  if (!store || (store.kind !== "shopify" && store.kind !== "vtex") || !hostMatches(store, url)) {
    throw new VariantsError("Producto no válido", 400);
  }
  const ref = productRef(storeId, url);
  if (!ref) throw new VariantsError("Producto no válido", 400);

  if (store.kind === "shopify") {
    const data = (await getJson(`https://${store.host}/products/${encodeURIComponent(ref)}.js`)) as ShopifyJsProduct;
    if (!Array.isArray(data?.variants)) throw new VariantsError("Respuesta inesperada de la tienda");
    return shopifyVariants(data);
  }
  const data = (await getJson(
    `https://${store.host}/api/catalog_system/pub/products/search/${encodeURIComponent(ref)}/p`,
  )) as VtexProductBySlug[];
  if (!Array.isArray(data) || !data[0]) throw new VariantsError("La tienda ya no tiene este producto", 404);
  return vtexVariants(data[0]);
}
