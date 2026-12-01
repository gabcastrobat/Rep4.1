import type { Category } from "./types";

export interface StoreConfig {
  id: string;
  name: string;
  /** Host de la tienda. Todas usan la API pública de catálogo de VTEX. */
  host: string;
  categories: Category[];
  /** Color de marca para el badge en la UI. */
  color: string;
  /** Moneda en que la tienda publica precios. */
  currency: "COP" | "USD";
  /**
   * En Colombia el Estatuto del Consumidor obliga a mostrar el precio final con
   * impuestos incluidos, así que las tiendas locales publican el total.
   * Una tienda extranjera que publique sin impuestos iría en `false`.
   */
  pricesIncludeTax: boolean;
}

export const STORES: StoreConfig[] = [
  // Tecnología
  { id: "olimpica", name: "Olímpica", host: "www.olimpica.com", categories: ["tecnologia"], color: "#E30613", currency: "COP", pricesIncludeTax: true },
  { id: "panamericana", name: "Panamericana", host: "www.panamericana.com.co", categories: ["tecnologia"], color: "#0057B8", currency: "COP", pricesIncludeTax: true },
  { id: "jumbo", name: "Jumbo", host: "www.jumbocolombia.com", categories: ["tecnologia", "ropa"], color: "#00A651", currency: "COP", pricesIncludeTax: true },
  // Ropa
  { id: "arturocalle", name: "Arturo Calle", host: "www.arturocalle.com", categories: ["ropa"], color: "#1F2A44", currency: "COP", pricesIncludeTax: true },
  { id: "tennis", name: "Tennis", host: "www.tennis.com.co", categories: ["ropa"], color: "#111111", currency: "COP", pricesIncludeTax: true },
  { id: "studiof", name: "Studio F", host: "www.studiof.com.co", categories: ["ropa"], color: "#B0005B", currency: "COP", pricesIncludeTax: true },
  { id: "velez", name: "Vélez", host: "www.velez.com.co", categories: ["ropa"], color: "#7A4A2A", currency: "COP", pricesIncludeTax: true },
  { id: "offcorss", name: "Offcorss", host: "www.offcorss.com", categories: ["ropa"], color: "#F39200", currency: "COP", pricesIncludeTax: true },
  { id: "pilatos", name: "Pilatos", host: "www.pilatos.com", categories: ["ropa"], color: "#5B5B5B", currency: "COP", pricesIncludeTax: true },
];

export function storesFor(category: Category | "todo"): StoreConfig[] {
  return category === "todo" ? STORES : STORES.filter((s) => s.categories.includes(category));
}

export function storeById(id: string): StoreConfig | undefined {
  return STORES.find((s) => s.id === id);
}
