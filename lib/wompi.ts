import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Cobros con Wompi (Web Checkout). Variables en Vercel, del Dashboard de Comercios de Wompi
 * (Desarrolladores → Secretos para integración técnica):
 * - WOMPI_PUBLIC_KEY: `pub_test_…` (sandbox) o `pub_prod_…` (dinero real).
 * - WOMPI_INTEGRITY_SECRET: `test_integrity_…` / `prod_integrity_…`, firma cada cobro.
 * - WOMPI_EVENTS_SECRET: `test_events_…` / `prod_events_…`, verifica los avisos que Wompi manda a
 *   `https://<tu-dominio>/api/wompi/events` (configura esa URL de eventos en el dashboard).
 *
 * El ambiente (sandbox o producción) sale del prefijo de la llave pública.
 */

export interface WompiConfig {
  publicKey: string;
  integritySecret: string;
  eventsSecret: string;
  test: boolean;
  apiBase: string;
}

export function wompiConfig(): WompiConfig | null {
  const publicKey = process.env.WOMPI_PUBLIC_KEY?.trim();
  const integritySecret = process.env.WOMPI_INTEGRITY_SECRET?.trim();
  const eventsSecret = process.env.WOMPI_EVENTS_SECRET?.trim();
  if (!publicKey || !integritySecret || !eventsSecret) return null;
  const test = !publicKey.startsWith("pub_prod_");
  return {
    publicKey,
    integritySecret,
    eventsSecret,
    test,
    apiBase: test ? "https://sandbox.wompi.co/v1" : "https://production.wompi.co/v1",
  };
}

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/** Firma de integridad: SHA256 de "<referencia><monto en centavos><moneda><secreto de integridad>". */
export function integritySignature(reference: string, amountInCents: number, currency: string, secret: string): string {
  return sha256(`${reference}${amountInCents}${currency}${secret}`);
}

export interface CheckoutParams {
  reference: string;
  amountInCents: number;
  redirectUrl: string;
  email?: string;
  fullName?: string;
  phone?: string;
  legalId?: string;
  shipping?: { addressLine1: string; city: string; region: string; phone: string };
}

/** URL del Web Checkout de Wompi para este cobro. */
export function checkoutUrl(cfg: Pick<WompiConfig, "publicKey" | "integritySecret">, p: CheckoutParams): string {
  const q = new URLSearchParams({
    "public-key": cfg.publicKey,
    currency: "COP",
    "amount-in-cents": String(p.amountInCents),
    reference: p.reference,
    "signature:integrity": integritySignature(p.reference, p.amountInCents, "COP", cfg.integritySecret),
    "redirect-url": p.redirectUrl,
  });
  if (p.email) q.set("customer-data:email", p.email);
  if (p.fullName) q.set("customer-data:full-name", p.fullName);
  if (p.phone) {
    q.set("customer-data:phone-number", p.phone);
    q.set("customer-data:phone-number-prefix", "+57");
  }
  if (p.legalId) {
    q.set("customer-data:legal-id", p.legalId);
    q.set("customer-data:legal-id-type", "CC");
  }
  if (p.shipping) {
    q.set("shipping-address:address-line-1", p.shipping.addressLine1);
    q.set("shipping-address:country", "CO");
    q.set("shipping-address:city", p.shipping.city);
    q.set("shipping-address:region", p.shipping.region);
    q.set("shipping-address:phone-number", p.shipping.phone);
  }
  return `https://checkout.wompi.co/p/?${q}`;
}

export type WompiStatus = "PENDING" | "APPROVED" | "DECLINED" | "VOIDED" | "ERROR";
const STATUSES = new Set<WompiStatus>(["PENDING", "APPROVED", "DECLINED", "VOIDED", "ERROR"]);

export interface WompiTransaction {
  id: string;
  reference: string;
  status: WompiStatus;
  amount_in_cents: number;
  currency: string;
  payment_method_type?: string;
}

export function parseTransaction(raw: unknown): WompiTransaction | null {
  if (typeof raw !== "object" || raw === null) return null;
  const t = raw as Record<string, unknown>;
  if (
    typeof t.id !== "string" ||
    typeof t.reference !== "string" ||
    typeof t.status !== "string" ||
    !STATUSES.has(t.status as WompiStatus) ||
    typeof t.amount_in_cents !== "number" ||
    typeof t.currency !== "string"
  ) {
    return null;
  }
  return {
    id: t.id,
    reference: t.reference,
    status: t.status as WompiStatus,
    amount_in_cents: t.amount_in_cents,
    currency: t.currency,
    payment_method_type: typeof t.payment_method_type === "string" ? t.payment_method_type : undefined,
  };
}

/** Valor de una ruta como "transaction.status" dentro de `data`. */
function pick(data: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (typeof o === "object" && o !== null ? (o as Record<string, unknown>)[k] : undefined), data);
}

export interface WompiEvent {
  event: string;
  data: unknown;
  signature: { properties: string[]; checksum: string };
  timestamp: number;
}

/**
 * ¿El aviso viene de Wompi? Checksum = SHA256 de los valores de `signature.properties` (dentro de `data`),
 * en orden, + `timestamp` + secreto de eventos.
 */
export function verifyEvent(body: unknown, eventsSecret: string): body is WompiEvent {
  if (typeof body !== "object" || body === null) return false;
  const e = body as Partial<WompiEvent>;
  const props = e.signature?.properties;
  const checksum = e.signature?.checksum;
  if (!Array.isArray(props) || typeof checksum !== "string" || typeof e.timestamp !== "number") return false;
  const values = props.map((p) => pick(e.data, p));
  if (values.some((v) => v === undefined || v === null || typeof v === "object")) return false;
  const expected = Buffer.from(sha256(`${values.join("")}${e.timestamp}${eventsSecret}`), "hex");
  const got = Buffer.from(checksum.toLowerCase(), "hex");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Consulta una transacción en Wompi (endpoint público). Sirve al volver del checkout, sin esperar el aviso. */
export async function fetchTransaction(cfg: Pick<WompiConfig, "apiBase">, id: string): Promise<WompiTransaction | null> {
  if (!/^[\w-]{1,80}$/.test(id)) return null;
  const res = await fetch(`${cfg.apiBase}/transactions/${id}`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { data?: unknown };
  return parseTransaction(body.data);
}

/** Referencia única del cobro: "PIL-" + tiempo + aleatorio (Wompi acepta letras, números y guiones). */
export function newReference(now = Date.now()): string {
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(36).padStart(2, "0")).join("");
  return `PIL-${now.toString(36).toUpperCase()}-${rand.toUpperCase()}`;
}
