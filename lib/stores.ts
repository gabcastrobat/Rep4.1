import type { Gender } from "./gender";
import type { Category } from "./types";

export type StoreKind = "vtex" | "falabella" | "steam" | "playstation" | "epic";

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
   * PlayStation Store cobra en dólares sin IVA: el banco retiene el 19 % al pagar, así que va en `false`.
   */
  pricesIncludeTax: boolean;
  /** Marca de un solo público (p. ej. Naf Naf → mujer): se usa si la prenda no dice para quién es. */
  defaultGender?: Gender;
}

export const STORES: StoreConfig[] = [
  // Tecnología
  { kind: "vtex", id: "olimpica", name: "Olímpica", host: "www.olimpica.com", categories: ["tecnologia"], color: "#E30613", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "panamericana", name: "Panamericana", host: "www.panamericana.com.co", categories: ["tecnologia"], color: "#0057B8", currency: "COP", pricesIncludeTax: true },
  { kind: "vtex", id: "jumbo", name: "Jumbo", host: "www.jumbocolombia.com", categories: ["tecnologia", "ropa"], color: "#00A651", currency: "COP", pricesIncludeTax: true },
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
  // Juegos digitales
  { kind: "steam", id: "steam", name: "Steam", host: "store.steampowered.com", categories: ["juegos"], color: "#1B2838", currency: "COP", pricesIncludeTax: true },
  { kind: "playstation", id: "playstation", name: "PlayStation", host: "store.playstation.com", categories: ["juegos"], color: "#0070D1", currency: "USD", pricesIncludeTax: false },
  { kind: "epic", id: "epic", name: "Epic Games", host: "store.epicgames.com", categories: ["juegos"], color: "#2A2A2A", currency: "COP", pricesIncludeTax: true },
];

export function storesFor(category: Category | "todo"): StoreConfig[] {
  return category === "todo" ? STORES : STORES.filter((s) => s.categories.includes(category));
}

export function storeById(id: string): StoreConfig | undefined {
  return STORES.find((s) => s.id === id);
}
