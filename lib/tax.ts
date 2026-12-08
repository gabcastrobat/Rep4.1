import type { Category, PriceBreakdown, ProductType } from "./types";

function envNumber(name: string, fallback: number): number {
  const raw = typeof process !== "undefined" ? process.env[name] : undefined;
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * Reglas de IVA en Colombia (Estatuto Tributario).
 * - Tarifa general: 19 %.
 * - Art. 478: los libros están exentos (tarifa 0 %).
 * - Art. 424: excluidos los computadores personales (escritorio o portátil) que no superen 50 UVT
 *   y los dispositivos móviles inteligentes (celulares y tabletas) que no superen 22 UVT.
 * - UVT 2026: $52.374 (Resolución DIAN 000238 de 2025).
 * Se pueden sobrescribir con variables de entorno cuando cambie el año gravable.
 */
export const TAX_RULES = {
  year: 2026,
  uvt: envNumber("UVT_COP", 52_374),
  ivaGeneral: envNumber("IVA_GENERAL", 0.19),
  computerCapUvt: 50,
  mobileCapUvt: 22,
};

export const computerCap = () => Math.round(TAX_RULES.uvt * TAX_RULES.computerCapUvt);
export const mobileCap = () => Math.round(TAX_RULES.uvt * TAX_RULES.mobileCapUvt);

const ACCESSORY =
  /\b(funda|estuche|forro|cargador|cable|protector|vidrio|templado|mouse|teclado|maleta|morral|mochila|base refrigerante|soporte|adaptador|bater[ií]a|l[aá]piz|stylus|pel[ií]cula|correa|hub|dock|repuesto|carcasa|skin|sticker|aud[ií]fonos?|auriculares|manos libres|buds|airpods|parlantes?|smartwatch|reloj|power ?bank)\b/i;

const STARTS_COMPUTER = /^(computador|port[aá]til|laptop|notebook|macbook|chromebook|all[ -]in[ -]one|pc )/i;
const STARTS_PHONE = /^(celular|smartphone|tel[eé]fono (m[oó]vil|celular)|iphone)/i;
const STARTS_TABLET = /^(tablet|tableta|ipad)/i;

const CAT_COMPUTER = /(computador|port[aá]til|laptop)/i;
const CAT_PHONE = /(celular|smartphone)/i;
const CAT_TABLET = /tablet/i;

/** Decide si el producto es computador, celular, tableta u otra cosa (gravada al 19 %). */
export function detectProductType(title: string, categoryPath: string[], category: Category): ProductType {
  if (category === "ropa") return "ropa";
  if (category === "libros") return "libro";
  if (category === "juegos") return "juego";
  const t = title.trim();
  if (STARTS_COMPUTER.test(t)) return "computador";
  if (STARTS_PHONE.test(t)) return "celular";
  if (STARTS_TABLET.test(t)) return "tablet";

  // Si no lo dice el nombre, miramos la categoría más específica,
  // pero un accesorio dentro de "Celulares" (funda, cargador…) sigue gravado.
  if (ACCESSORY.test(t)) return "tecnologia";
  const leaf = (categoryPath[0] ?? "").split("/").filter(Boolean).slice(1).join("/");
  if (CAT_COMPUTER.test(leaf)) return "computador";
  if (CAT_TABLET.test(leaf)) return "tablet";
  if (CAT_PHONE.test(leaf)) return "celular";
  return "tecnologia";
}

export interface TaxInput {
  amount: number;
  currency: string;
  /** Multiplicador para llevar `amount` a COP. */
  fxToCop: number;
  /** ¿El precio publicado ya incluye IVA? */
  includesTax: boolean;
  /** Impuesto que la tienda reporta aparte (VTEX `Tax`), en la moneda de origen. */
  reportedTax?: number;
  productType: ProductType;
}

const fmt = (n: number) => "$" + Math.round(n).toLocaleString("es-CO");

/**
 * Calcula base, IVA y total en COP.
 * Precio con IVA incluido → base = total / (1 + tarifa).
 * Precio sin IVA → total = base × (1 + tarifa).
 * La exclusión por tope de UVT se evalúa sobre el precio de venta en COP.
 */
export function computeTax(input: TaxInput): PriceBreakdown {
  const fx = input.currency === "COP" ? 1 : input.fxToCop;
  const priceCop = Math.round(input.amount * fx);
  const reportedTaxCop = Math.round((input.reportedTax ?? 0) * fx);

  let rate = TAX_RULES.ivaGeneral;
  let taxNote: string | undefined;
  const pct = Math.round(TAX_RULES.ivaGeneral * 100);

  if (input.productType === "computador") {
    const cap = computerCap();
    if (priceCop <= cap) {
      rate = 0;
      taxNote = `Computador de hasta ${TAX_RULES.computerCapUvt} UVT (${fmt(cap)}): excluido de IVA (art. 424 E.T.).`;
    } else {
      taxNote = `Supera ${TAX_RULES.computerCapUvt} UVT (${fmt(cap)}), así que paga IVA del ${pct} %.`;
    }
  } else if (input.productType === "libro") {
    rate = 0;
    taxNote = "Los libros están exentos de IVA (art. 478 E.T.): el precio de la tienda no lleva el 19 %.";
  } else if (input.productType === "suscripcion") {
    taxNote = input.includesTax
      ? `Servicio digital: el precio publicado en Colombia ya incluye el IVA del ${pct} %.`
      : `Se cobra en ${input.currency}: lo pasamos a pesos con la TRM del día y sumamos el IVA del ${pct} % por servicio digital del exterior (estimado). Tu banco puede usar otra tasa y cobrar comisión.`;
  } else if (input.productType === "juego") {
    taxNote = input.includesTax
      ? `Juego digital: IVA del ${pct} % por servicio digital desde el exterior, incluido en el precio de la tienda (estimado).`
      : `La tienda cobra en ${input.currency}: lo pasamos a pesos con la TRM del día y sumamos el IVA del ${pct} % que tu banco retiene al pagar. Tu banco puede usar otra tasa de cambio.`;
  } else if (input.productType === "celular" || input.productType === "tablet") {
    const cap = mobileCap();
    const what = input.productType === "celular" ? "Celular" : "Tableta";
    if (priceCop <= cap) {
      rate = 0;
      taxNote = `${what} de hasta ${TAX_RULES.mobileCapUvt} UVT (${fmt(cap)}): excluido de IVA (art. 424 E.T.).`;
    } else {
      taxNote = `Supera ${TAX_RULES.mobileCapUvt} UVT (${fmt(cap)}), así que paga IVA del ${pct} %.`;
    }
  }

  let base: number;
  let iva: number;
  let total: number;

  if (reportedTaxCop > 0) {
    // La tienda cobra el impuesto aparte: el precio publicado es la base.
    base = priceCop;
    iva = reportedTaxCop;
    total = base + iva;
    rate = base > 0 ? iva / base : rate;
    taxNote = "La tienda suma el impuesto en el checkout; ya está incluido en el total.";
  } else if (input.includesTax) {
    total = priceCop;
    base = Math.round(total / (1 + rate));
    iva = total - base;
  } else {
    base = priceCop;
    iva = Math.round(base * rate);
    total = base + iva;
  }

  const ratePct = Math.round(rate * 100);
  return {
    base,
    iva,
    ivaRate: rate,
    total,
    taxLabel:
      total === 0 ? "Gratis" : input.productType === "libro" && rate === 0 ? "Exento de IVA" : rate === 0 ? "Excluido de IVA" : `IVA ${ratePct} %`,
    taxNote,
    sourceCurrency: input.currency,
    fxRate: fx,
  };
}
