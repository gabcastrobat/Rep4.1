import type { StoreConfig } from "./stores";
import type { Category, Deal } from "./types";
import { detectGender } from "./gender";
import { computeTax, detectProductType } from "./tax";

/** Subconjunto de la respuesta de /api/catalog_system/pub/products/search que usamos. */
export interface VtexOffer {
  Price: number;
  ListPrice: number;
  PriceWithoutDiscount: number;
  AvailableQuantity: number;
  IsAvailable?: boolean;
  Tax?: number;
}
export interface VtexItem {
  itemId: string;
  images?: { imageUrl: string }[];
  sellers?: { sellerId: string; commertialOffer: VtexOffer }[];
}
export interface VtexProduct {
  productId: string;
  productName: string;
  brand?: string;
  linkText: string;
  link?: string;
  categories?: string[];
  items?: VtexItem[];
}

const UA = "Mozilla/5.0 (compatible; PilasOfertas/1.0; +https://vercel.app)";

const TECH =
  /(tecnolog|computad|port[aá]til|celular|smartphone|tablet|televis|\btv\b|televisor|audio|aud[ií]fon|consola|videojueg|gamer|gaming|electr[oó]nic|inform[aá]tic|c[aá]mara|smartwatch|reloj(es)? inteligente|monitor|impresora|parlante|wearable|drone|proyector|perif[eé]ric)/i;
/**
 * Para el nombre se excluye "portátil": también lo son lámparas, sofás inflables y aspiradoras.
 * "TV" solo cuenta al inicio ("TV 50\" Challenger"): "Mueble para TV" no es tecnología.
 */
const TECH_NAME =
  /(^tv\b|computador|laptop|notebook|celular|smartphone|iphone|ipad|tablet|televisor|smart ?tv|aud[ií]fon|consola|playstation|xbox|nintendo|smartwatch|monitor|impresora|parlante|c[aá]mara digital|drone|proyector)/i;

const FASHION =
  /(ropa|moda|vestuario|prenda|calzado|zapat|tenis|camis|jean|pantal|vestido|blusa|chaqueta|buzo|falda|pijama|lencer|bermuda|short|sudadera|chaleco|abrigo|polo)/i;

function segments(path: string | undefined): string[] {
  return (path ?? "").split("/").filter(Boolean);
}

/** Ubica el producto en tecnología o ropa. Devuelve null si no es de ninguna de las dos. */
/** Lo que algunas marcas de moda venden aparte de ropa (Lili Pink: perfumes, maquillaje, hogar). */
const NOT_FASHION = /(belleza|perfum|splash|maquillaje|cuidado (facial|corporal)|hogar|decoraci|mascota)/i;

/** Un segmento de categoría que es exactamente "Libros" (Panamericana: "/Libros/…", Jumbo: "/Libros Y Papelería/Libros/…"). */
const BOOK_SEGMENT = /^libros?$/i;
/** Lo que cuelga de "Libros" pero no es un libro: láminas, álbumes, periódicos, papelería. */
const NOT_BOOK = /(coleccionable|l[aá]minas?|stickers?|[aá]lbum|revistas?|peri[oó]dicos?|papeler|agendas?|cuadernos?)/i;

export function isBookPath(path: string | undefined): boolean {
  const segs = segments(path).map((s) => s.trim());
  const i = segs.findIndex((s) => BOOK_SEGMENT.test(s));
  return i >= 0 && !segs.slice(i + 1).some((s) => NOT_BOOK.test(s));
}

export function classify(p: VtexProduct, store: StoreConfig): Category | null {
  if (store.wholeCatalog && store.categories.length === 1) return store.categories[0];
  if (store.categories.length === 1 && store.categories[0] === "ropa") {
    return NOT_FASHION.test(p.categories?.[0] ?? "") ? null : "ropa";
  }

  const segs = segments(p.categories?.[0]);
  const leaf = segs.length > 1 ? segs.slice(1).join(" / ") : segs.join(" / ");
  const root = segs[0] ?? "";

  let found: Category | null = null;
  // Libros primero: "/Libros/Tecnología/…" es un libro, no un aparato.
  if (isBookPath(p.categories?.[0])) found = "libros";
  else if (segs.some((s) => BOOK_SEGMENT.test(s.trim()))) return null;
  else if (TECH.test(leaf)) found = "tecnologia";
  else if (FASHION.test(leaf) || FASHION.test(root)) found = "ropa";
  else if (TECH_NAME.test(p.productName)) found = "tecnologia";

  return found && store.categories.includes(found) ? found : null;
}

const STOPWORDS = new Set(["de", "del", "la", "el", "los", "las", "para", "con", "en", "y", "a", "un", "una", "por"]);

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Raíz simple: quita el plural para que "jeans" encuentre "jean" y "portátiles" encuentre "portátil". */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** ¿Todas las palabras de la búsqueda aparecen en el texto? Ignora tildes, mayúsculas y plurales. */
export function matchesText(text: string, query: string): boolean {
  const haystack = fold(text);
  const tokens = fold(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
  return tokens.every((t) => haystack.includes(stem(t)));
}

/** ¿Todas las palabras de la búsqueda aparecen en nombre, marca o categoría? */
export function matchesQuery(p: VtexProduct, query: string): boolean {
  return matchesText(`${p.productName} ${p.brand ?? ""} ${(p.categories ?? []).join(" ")}`, query);
}

export function resizeVtexImage(url: string | undefined, size = 400): string | undefined {
  if (!url) return undefined;
  return url
    .replace(/^http:\/\//, "https://")
    .replace(/\/arquivos\/ids\/(\d+)(?:-\d+-\d+)?\//, `/arquivos/ids/$1-${size}-${size}/`);
}

/** Convierte un producto VTEX en un Deal con precios en COP e impuestos. */
export function normalizeVtexProduct(p: VtexProduct, store: StoreConfig, fxToCop: number): Deal | null {
  const category = classify(p, store);
  if (!category) return null;

  let best: { offer: VtexOffer; item: VtexItem } | null = null;
  for (const item of p.items ?? []) {
    for (const seller of item.sellers ?? []) {
      const o = seller.commertialOffer;
      if (!o || !(o.Price > 0)) continue;
      const available = o.IsAvailable ?? o.AvailableQuantity > 0;
      if (!available || o.AvailableQuantity <= 0) continue;
      if (!best || o.Price < best.offer.Price) best = { offer: o, item };
    }
  }
  if (!best) return null;

  const { offer, item } = best;
  const productType = detectProductType(p.productName, p.categories ?? [], category);
  const price = computeTax({
    amount: offer.Price,
    currency: store.currency,
    fxToCop,
    includesTax: store.pricesIncludeTax,
    reportedTax: offer.Tax,
    productType,
  });

  const priceCop = offer.Price * price.fxRate;
  const ref = Math.max(offer.ListPrice ?? 0, offer.PriceWithoutDiscount ?? 0);
  // El precio de referencia se lleva a COP con la misma proporción de impuestos que el actual.
  const referencePrice = ref > offer.Price ? Math.round(ref * price.fxRate * (price.total / priceCop)) : undefined;
  const savings = referencePrice ? referencePrice - price.total : 0;
  const discountPct = referencePrice ? Math.floor((savings / referencePrice) * 100) : 0;

  return {
    id: `${store.id}:${p.productId}`,
    title: p.productName.trim(),
    brand: (p.brand ?? "").trim(),
    storeId: store.id,
    storeName: store.name,
    category,
    productType,
    url: `https://${store.host}/${p.linkText}/p`,
    image: resizeVtexImage(item.images?.[0]?.imageUrl),
    price,
    referencePrice,
    discountPct,
    savings,
    suspicious: discountPct > 80,
    gender: category === "ropa" ? detectGender(p.productName, p.categories ?? [], store.defaultGender) : undefined,
  };
}

export interface VtexSearchOptions {
  count: number;
  /** p. ej. "OrderByBestDiscountDESC". Sin valor = relevancia. */
  orderBy?: string;
  /** Ruta de categoría ("libros"): limita la búsqueda a esa sección de la tienda. */
  path?: string;
  timeoutMs?: number;
}

export async function fetchVtexProducts(store: StoreConfig, query: string, opts: VtexSearchOptions): Promise<VtexProduct[]> {
  // Ojo: VTEX responde 400 si el espacio llega como "+", por eso no se usa URLSearchParams.
  const to = Math.min(Math.max(opts.count, 1), 50) - 1;
  // Sin término de búsqueda VTEX devuelve todo el catálogo (útil con O=OrderByBestDiscountDESC).
  const ft = query ? `ft=${encodeURIComponent(query)}&` : "";
  const path = opts.path ? `/${opts.path.split("/").map(encodeURIComponent).join("/")}` : "";
  let url = `https://${store.host}/api/catalog_system/pub/products/search${path}?${ft}_from=0&_to=${to}`;
  if (opts.orderBy) url += `&O=${encodeURIComponent(opts.orderBy)}`;

  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": UA },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
    // Las respuestas de VTEX pesan varios MB: se cachea el resultado normalizado, no el crudo.
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error("Respuesta inesperada");
  return data as VtexProduct[];
}
