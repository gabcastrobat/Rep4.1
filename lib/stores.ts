import type { Gender } from "./gender";
import type { Category } from "./types";

export type StoreKind = "vtex" | "shopify" | "falabella" | "homecenter" | "steam" | "playstation" | "epic" | "gog";

export interface StoreConfig {
  id: string;
  name: string;
  /** De qué API se leen los productos. */
  kind: StoreKind;
  /** Host de la tienda. */
  host: string;
  categories: Category[];
  /** Color de marca para el badge en la UI. */
  color: string;
  /** Moneda en que la tienda publica precios. */
  currency: "COP" | "USD";
  /**
   * En Colombia el Estatuto del Consumidor obliga a mostrar el precio final con
   * impuestos incluidos, así que las tiendas locales publican el total.
   * PlayStation Store y GOG cobran en dólares sin IVA: el banco retiene el 19 % al pagar, así que van en `false`.
   */
  pricesIncludeTax: boolean;
  /** Marca que se muestra en vez del "vendor" de Shopify, cuando la tienda lo llena con otra cosa. */
  brand?: string;
  /** Marca de un solo público (p. ej. Naf Naf → mujer): se usa si la prenda no dice para quién es. */
  defaultGender?: Gender;
  /**
   * Todo el catálogo es de la única categoría de la tienda, aunque sus categorías no lo digan
   * (Garmin: "Relojes deportivos", "Ciclocomputadores"). Sin esto se clasifica producto por producto.
   */
  wholeCatalog?: boolean;
  /**
   * Ruta de categoría VTEX por sección (p. ej. libros → "libros"). La vitrina pide esa ruta ordenada
   * por descuento en vez de recorrer búsquedas, y la búsqueda en esa sección se limita a ella.
   */
  catalogPaths?: Partial<Record<Category, string>>;
}

export const STORES: StoreConfig[] = [
  // Tecnología
  { kind: "vtex", id: "olimpica", name: "Olímpica", host: "www.olimpica.com", categories: ["tecnologia"], color: "#E30613", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "panamericana", name: "Panamericana", host: "www.panamericana.com.co", categories: ["tecnologia", "libros"], catalogPaths: { libros: "libros" }, color: "#0057B8", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "challenger", name: "Challenger", host: "www.challenger.com.co", categories: ["tecnologia"], color: "#C8102E", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "garmin", name: "Garmin", host: "www.garmin.com.co", categories: ["tecnologia"], wholeCatalog: true, color: "#007CC3", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "sony", name: "Sony Store", host: "store.sony.com.co", categories: ["tecnologia"], color: "#000000", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "maccenter", name: "Mac Center", host: "mac-center.com", categories: ["tecnologia"], color: "#3A3A3C", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "ishop", name: "iShop", host: "co.tiendasishop.com", categories: ["tecnologia"], color: "#0071E3", currency: "COP", pricesIncludeTax: true },
  { kind: "homecenter", id: "homecenter", name: "Homecenter", host: "www.homecenter.com.co", categories: ["tecnologia"], color: "#E4002B", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "jumbo", name: "Jumbo", host: "www.jumbocolombia.com", categories: ["tecnologia", "ropa", "libros"], catalogPaths: { libros: "libros-y-papeleria/libros" }, color: "#00A651", currency: "COP", pricesIncludeTax: true },
  // Tecnología y ropa (marketplace)
  { kind: "falabella", id: "falabella", name: "Falabella", host: "www.falabella.com.co", categories: ["tecnologia", "ropa"], color: "#4A7A00", currency: "COP", pricesIncludeTax: true },
  // Ropa
  { kind: "vtex", id: "arturocalle", name: "Arturo Calle", host: "www.arturocalle.com", categories: ["ropa"], color: "#1F2A44", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "tennis", name: "Tennis", host: "www.tennis.com.co", categories: ["ropa"], color: "#111111", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "studiof", name: "Studio F", host: "www.studiof.com.co", categories: ["ropa"], defaultGender: "mujer", color: "#B0005B", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "velez", name: "Vélez", host: "www.velez.com.co", categories: ["ropa"], color: "#7A4A2A", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "offcorss", name: "Offcorss", host: "www.offcorss.com", categories: ["ropa"], defaultGender: "ninos", color: "#F39200", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "pilatos", name: "Pilatos", host: "www.pilatos.com", categories: ["ropa"], color: "#5B5B5B", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "chevignon", name: "Chevignon", host: "www.chevignon.com.co", categories: ["ropa"], color: "#14213D", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "americanino", name: "Americanino", host: "www.americanino.com", categories: ["ropa"], color: "#7B2D26", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "rifle", name: "Rifle", host: "www.rifle.com.co", categories: ["ropa"], color: "#B71C1C", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "nafnaf", name: "Naf Naf", host: "www.nafnaf.com.co", categories: ["ropa"], defaultGender: "mujer", color: "#C2185B", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "ela", name: "Ela", host: "www.ela.com.co", categories: ["ropa"], defaultGender: "mujer", color: "#7B1FA2", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "lilipink", name: "Lili Pink", host: "www.lilipink.com", categories: ["ropa"], defaultGender: "mujer", color: "#E0457B", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "bosi", name: "Bosi", host: "www.bosi.com.co", categories: ["ropa"], color: "#8B5E34", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "mariohernandez", name: "Mario Hernández", host: "www.mariohernandez.com.co", categories: ["ropa"], color: "#5A3825", currency: "COP", pricesIncludeTax: true },
  // Ropa en Shopify (Grupo Crystal)
  { kind: "shopify", id: "gef", name: "Gef", host: "www.gef.co", categories: ["ropa"], color: "#1D3557", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "puntoblanco", name: "Punto Blanco", host: "www.puntoblanco.co", categories: ["ropa"], color: "#2B2D42", currency: "COP", pricesIncludeTax: true },
  // Ropa, calzado y accesorios en Shopify: marcas colombianas y tiendas oficiales en Colombia
  { kind: "shopify", id: "aguabendita", name: "Agua Bendita", host: "www.aguabendita.com.co", brand: "Agua Bendita", categories: ["ropa"], color: "#D9668B", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "dulzamara", name: "Dulzamara", host: "www.dulzamara.com", brand: "Dulzamara", categories: ["ropa"], defaultGender: "mujer", color: "#C98B6B", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "mussi", name: "Mussi", host: "www.mussi.com.co", brand: "Mussi", categories: ["ropa"], defaultGender: "mujer", color: "#8C5A3C", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "hushpuppies", name: "Hush Puppies", host: "www.hushpuppies.com.co", brand: "Hush Puppies", categories: ["ropa"], color: "#9C6B30", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "merrell", name: "Merrell", host: "www.merrell.com.co", brand: "Merrell", categories: ["ropa"], color: "#3D3D3D", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "columbia", name: "Columbia", host: "www.columbia.com.co", brand: "Columbia", categories: ["ropa"], color: "#1F5C99", currency: "COP", pricesIncludeTax: true },
  { kind: "shopify", id: "babyfresh", name: "Baby Fresh", host: "www.babyfresh.co", categories: ["ropa"], defaultGender: "ninos", color: "#4CB5AE", currency: "COP", pricesIncludeTax: true },
  // Libros
  { kind: "vtex", id: "librerianacional", name: "Librería Nacional", host: "www.librerianacional.com", categories: ["libros"], catalogPaths: { libros: "libros" }, color: "#B3121D", currency: "COP", pricesIncludeTax: true },
  // Juegos digitales
  { kind: "steam", id: "steam", name: "Steam", host: "store.steampowered.com", categories: ["juegos"], color: "#1B2838", currency: "COP", pricesIncludeTax: true },
  { kind: "playstation", id: "playstation", name: "PlayStation", host: "store.playstation.com", categories: ["juegos"], color: "#0070D1", currency: "USD", pricesIncludeTax: false },
  { kind: "gog", id: "gog", name: "GOG", host: "www.gog.com", categories: ["juegos"], color: "#7B2FBE", currency: "USD", pricesIncludeTax: false },
  { kind: "epic", id: "epic", name: "Epic Games", host: "store.epicgames.com", categories: ["juegos"], color: "#2A2A2A", currency: "COP", pricesIncludeTax: true },
];

export function storesFor(category: Category | "todo"): StoreConfig[] {
  return category === "todo" ? STORES : STORES.filter((s) => s.categories.includes(category));
}

export function storeById(id: string): StoreConfig | undefined {
  return STORES.find((s) => s.id === id);
}
