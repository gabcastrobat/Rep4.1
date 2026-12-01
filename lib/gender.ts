export type Gender = "hombre" | "mujer" | "unisex" | "ninos";

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const KIDS = /\b(nin[oa]s?|bebes?|kids|bambino|infantil|junior|juvenil|adolescentes?|teens?|recien nacid[oa]s?)\b/;
const WOMEN = /\b(mujer(es)?|damas?|femenin[oa]s?|chicas?|women|woman|ladies)\b/;
const MEN = /\b(hombres?|caballeros?|masculin[oa]s?|men|man)\b/;
const UNISEX = /\bunisex\b/;
/** Prendas que en estas tiendas son de mujer aunque el nombre no lo diga. */
const WOMEN_GARMENTS = /\b(blusas?|faldas?|pantys?|brasier|brassiere|bralette)\b/;

function fromText(text: string): Gender | undefined {
  const t = fold(text);
  if (!t) return undefined;
  if (KIDS.test(t)) return "ninos";
  const women = WOMEN.test(t);
  const men = MEN.test(t);
  if ((women && men) || UNISEX.test(t)) return "unisex";
  if (women) return "mujer";
  if (men) return "hombre";
  return undefined;
}

/**
 * Para quién es la prenda. Primero la categoría de la tienda ("Ropa Mujer/Jeans", "KIDS/Niña"),
 * que es lo más confiable; luego el nombre ("Jean para hombre"); por último el género de la marca
 * (Naf Naf, Ela…). Sin pistas devuelve undefined y la prenda solo aparece en "Todo".
 */
export function detectGender(title: string, categoryPaths: string[] = [], fallback?: Gender): Gender | undefined {
  return (
    fromText(categoryPaths[0] ?? "") ??
    fromText(title) ??
    fallback ??
    (WOMEN_GARMENTS.test(fold(title)) ? "mujer" : undefined)
  );
}

/** ¿La prenda entra en el filtro elegido? Lo unisex aparece tanto en Hombre como en Mujer. */
export function matchesGender(gender: Gender | undefined, filter: Gender | "todos"): boolean {
  if (filter === "todos") return true;
  if (gender === filter) return true;
  return gender === "unisex" && (filter === "hombre" || filter === "mujer");
}
