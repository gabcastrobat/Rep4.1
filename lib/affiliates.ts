import type { Destination } from "./outbound";
import { STORES } from "./stores";
import { SUBSCRIPTIONS } from "./subscriptions";

/**
 * Programas de afiliados activos. Se configuran con la variable de entorno `AFFILIATES` (JSON), sin tocar
 * código: la clave es el id de la tienda (`lib/stores.ts`), del servicio (`lib/subscriptions.ts`) o "lank".
 * Cada programa entrega su enlace de una de dos formas, y se copia tal cual del panel del programa:
 *
 * - `params`: parámetros que se agregan a la URL del producto (lo usual en programas propios de una tienda).
 *     {"gef": {"params": {"ref": "TU-CODIGO"}}}
 * - `template`: enlace de una red de afiliados que envuelve la URL del producto; `{url}` se reemplaza por
 *     la URL codificada.
 *     {"falabella": {"template": "https://red.example/click?id=123&destino={url}"}}
 *
 * Solo se lee en el servidor. Si el JSON no es válido no se activa ningún afiliado: mejor un clic sin
 * comisión que un enlace roto.
 */

export type AffiliateRule = { params: Record<string, string> } | { template: string };

/** En qué página aparece cada destino: las tiendas en la portada, los servicios y Lank en suscripciones. */
type Section = "tiendas" | "servicios";

/** Ids a los que se puede asignar un programa, con el nombre que se muestra en el aviso. */
const DESTINATION_NAMES: ReadonlyMap<string, { name: string; section: Section }> = new Map<
  string,
  { name: string; section: Section }
>([
  ...STORES.map((s) => [s.id, { name: s.name, section: "tiendas" }] as [string, { name: string; section: Section }]),
  ...SUBSCRIPTIONS.map((s) => [s.id, { name: s.name, section: "servicios" }] as [string, { name: string; section: Section }]),
  ["lank", { name: "Lank", section: "servicios" }],
]);

function parseRule(id: string, raw: unknown): AffiliateRule | null {
  if (!DESTINATION_NAMES.has(id)) {
    console.error(`AFFILIATES: "${id}" no es una tienda ni un servicio de pilas.; se ignora.`);
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;

  if (typeof r.template === "string") {
    let ok = false;
    try {
      ok = new URL(r.template.replace("{url}", "x")).protocol === "https:" && r.template.includes("{url}");
    } catch {}
    if (ok) return { template: r.template };
    console.error(`AFFILIATES: el template de "${id}" debe ser https e incluir {url}; se ignora.`);
    return null;
  }

  if (typeof r.params === "object" && r.params !== null) {
    const entries = Object.entries(r.params as Record<string, unknown>);
    if (entries.length && entries.every(([k, v]) => k && typeof v === "string" && v)) {
      return { params: Object.fromEntries(entries) as Record<string, string> };
    }
  }
  console.error(`AFFILIATES: "${id}" necesita "params" (texto) o "template"; se ignora.`);
  return null;
}

export function parseAffiliates(json: string | undefined): ReadonlyMap<string, AffiliateRule> {
  const rules = new Map<string, AffiliateRule>();
  if (!json?.trim()) return rules;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    console.error("AFFILIATES no es un JSON válido; no se activa ningún afiliado.");
    return rules;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return rules;
  for (const [id, raw] of Object.entries(data)) {
    const rule = parseRule(id, raw);
    if (rule) rules.set(id, rule);
  }
  return rules;
}

let cache: { json: string | undefined; rules: ReadonlyMap<string, AffiliateRule> } | undefined;

function activeRules(): ReadonlyMap<string, AffiliateRule> {
  const json = process.env.AFFILIATES;
  if (!cache || cache.json !== json) cache = { json, rules: parseAffiliates(json) };
  return cache.rules;
}

/** Aplica una regla a la URL de destino. Devuelve una URL nueva; no modifica la original. */
export function applyRule(url: URL, rule: AffiliateRule): URL {
  if ("template" in rule) return new URL(rule.template.replace("{url}", encodeURIComponent(url.toString())));
  const out = new URL(url);
  for (const [k, v] of Object.entries(rule.params)) out.searchParams.set(k, v);
  return out;
}

/** La URL con el enlace de afiliado de su tienda, si hay programa activo; si no, la misma URL. */
export function withAffiliate(url: URL, destination: Destination): { url: URL; affiliate: boolean } {
  const rule = activeRules().get(destination.id);
  return rule ? { url: applyRule(url, rule), affiliate: true } : { url: new URL(url), affiliate: false };
}

/** Ids con programa activo, para marcar sus enlaces en la interfaz. */
export function activeAffiliateIds(): string[] {
  return [...activeRules().keys()];
}

/** Nombres de las tiendas o los servicios con programa activo, para el aviso de su página. */
export function activeAffiliateNames(section: Section): string[] {
  return activeAffiliateIds()
    .map((id) => DESTINATION_NAMES.get(id)!)
    .filter((d) => d.section === section)
    .map((d) => d.name);
}

/** "A, B y C" */
function joinNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}

/**
 * Aviso de afiliados para el pie de cada página. Se arma con los programas activos, así nunca queda
 * desactualizado: sin programas dice que no hay afiliación; con programas dice cuáles.
 */
export function affiliateDisclosure(section: Section): string {
  const names = activeAffiliateNames(section);
  if (!names.length) {
    return section === "tiendas"
      ? "Pilas no está afiliado a ninguna de las tiendas."
      : "Pilas no está afiliado a ninguno de estos servicios.";
  }
  return (
    `Algunos enlaces son de afiliado (${joinNames(names)}): si compras por ahí, pilas. puede recibir una comisión. ` +
    "A ti no te cuesta más y no cambia qué ofertas mostramos ni su orden; esos enlaces dicen “Enlace de afiliado”."
  );
}
