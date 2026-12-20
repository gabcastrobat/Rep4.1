import type { Gender } from "./gender";

export type Category = "tecnologia" | "ropa" | "libros" | "juegos";

/** Tipo de producto que importa para decidir la tarifa de IVA. */
export type ProductType = "computador" | "celular" | "tablet" | "tecnologia" | "ropa" | "libro" | "juego" | "suscripcion";

export interface PriceBreakdown {
  /** Precio antes de IVA, en COP. */
  base: number;
  /** Valor del IVA, en COP. */
  iva: number;
  /** Tarifa aplicada (0.19, 0 …). */
  ivaRate: number;
  /** Lo que pagas: base + IVA, en COP. */
  total: number;
  /** Etiqueta corta para la UI: "IVA 19%" o "Excluido de IVA". */
  taxLabel: string;
  /** Explicación de la regla aplicada, si hay algo que contar. */
  taxNote?: string;
  /** Moneda en la que la tienda publica el precio. */
  sourceCurrency: string;
  /** Tasa usada para pasar a COP (1 si ya estaba en COP). */
  fxRate: number;
}

export interface Deal {
  id: string;
  title: string;
  brand: string;
  storeId: string;
  storeName: string;
  category: Category;
  productType: ProductType;
  url: string;
  image?: string;
  price: PriceBreakdown;
  /** Precio "antes" reportado por la tienda, ya en COP con IVA. */
  referencePrice?: number;
  /** Descuento entero 0–100 frente al precio de referencia. */
  discountPct: number;
  /** Ahorro en COP frente al precio de referencia. */
  savings: number;
  /** Descuentos >80 % suelen venir de precios "antes" inflados: se avisa en la UI. */
  suspicious: boolean;
  /** Etiqueta corta destacada, p. ej. "Gratis hasta 4 dic". */
  badge?: string;
  /** Solo ropa: para quién es la prenda. */
  gender?: Gender;
  /** Lo que dice el historial de precios de pilas. sobre este precio (ver lib/price-history.ts). */
  insight?: PriceInsight;
}

/**
 * Lectura del historial de precios, de lo más importante a lo menos:
 * - "cheaper-before": hace poco estuvo más barato; el "descuento" de hoy no es el mejor.
 * - "steady": lleva semanas al mismo precio; el precio "antes" no es de ahora.
 * - "lowest": bajó y es el precio más bajo que hemos visto en `days` días.
 */
export type PriceInsight =
  | { kind: "cheaper-before"; day: string; price: number }
  | { kind: "steady"; days: number }
  | { kind: "lowest"; days: number };

export interface SourceStatus {
  storeId: string;
  storeName: string;
  ok: boolean;
  count: number;
  error?: string;
}

export interface SearchResult {
  query: string;
  category: Category | "todo";
  deals: Deal[];
  sources: SourceStatus[];
  fetchedAt: string;
}
