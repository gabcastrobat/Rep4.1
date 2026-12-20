import { formatCop } from "./format";
import type { DueAlert } from "./alerts";
import type { FailingStore } from "./health";
import { FULFILLMENT_LABEL, type Fulfillment } from "./order-status";
import { getOrder, type Order } from "./orders";
import { outboundHref } from "./outbound";

/**
 * Correos de pedidos con Resend (https://resend.com), sin SDK: un POST a su API.
 * Variables en Vercel:
 * - RESEND_API_KEY: la llave de la API (`re_…`).
 * - EMAIL_FROM: remitente de un dominio verificado en Resend, p. ej. `pilas. <pedidos@tudominio.co>`.
 * - SITE_URL (opcional): dominio público para los enlaces del correo, p. ej. `https://pilas.co`.
 *
 * Sin estas variables no se manda nada y el sitio sigue igual (la página del pedido no promete correo).
 * Un correo que falla nunca rompe el pago: se registra en el log y ya.
 */

export interface EmailConfig {
  apiKey: string;
  from: string;
}

export function emailConfig(): EmailConfig | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  return apiKey && from ? { apiKey, from } : null;
}

export function emailConfigured(): boolean {
  return emailConfig() !== null;
}

export interface EmailMessage {
  to: string[];
  subject: string;
  html: string;
  text: string;
  /** Misma clave = mismo correo: Resend no lo manda dos veces en 24 h (aviso de Wompi repetido, doble clic). */
  idempotencyKey: string;
}

/** Manda un correo. Devuelve `false` (sin lanzar) si no está configurado o falla. */
export async function sendEmail(msg: EmailMessage, cfg = emailConfig()): Promise<boolean> {
  if (!cfg || !msg.to.length) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${cfg.apiKey}`,
        "content-type": "application/json",
        "idempotency-key": msg.idempotencyKey,
      },
      body: JSON.stringify({ from: cfg.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn(`[email] Resend respondió HTTP ${res.status} para "${msg.subject}": ${(await res.text()).slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[email] no se pudo mandar "${msg.subject}":`, err instanceof Error ? err.message : err);
    return false;
  }
}

/** Los títulos vienen de las tiendas y los datos de envío del cliente: todo se escapa antes de ir al HTML. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function siteUrl(): string {
  const raw = process.env.SITE_URL?.trim() || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return raw.replace(/\/+$/, "");
}

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function itemsHtml(order: Order): string {
  const rows = order.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0">${escapeHtml(i.title)}${i.variantTitle ? ` <span style="color:#666">(${escapeHtml(i.variantTitle)})</span>` : ""} × ${i.qty}</td>` +
        `<td style="padding:6px 0;text-align:right;white-space:nowrap">${formatCop(i.unitPrice * i.qty)}</td></tr>`,
    )
    .join("");
  return (
    `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}` +
    `<tr><td style="padding:6px 0;color:#666">Servicio pilas.</td><td style="padding:6px 0;text-align:right">${formatCop(order.commission)}</td></tr>` +
    `<tr><td style="padding:8px 0;font-weight:bold;border-top:1px solid #ddd">Total pagado</td>` +
    `<td style="padding:8px 0;text-align:right;font-weight:bold;border-top:1px solid #ddd">${formatCop(order.total)}</td></tr></table>`
  );
}

function itemsText(order: Order): string {
  return [
    ...order.items.map((i) => `- ${i.title}${i.variantTitle ? ` (${i.variantTitle})` : ""} × ${i.qty}: ${formatCop(i.unitPrice * i.qty)}`),
    `Servicio pilas.: ${formatCop(order.commission)}`,
    `Total pagado: ${formatCop(order.total)}`,
  ].join("\n");
}

function layout(title: string, body: string, why = "Recibes este correo por un pedido que hiciste en pilas."): string {
  return (
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#12150f">` +
    `<p style="font-size:22px;font-weight:bold;margin:0 0 16px">pilas<span style="color:#7cb518">.</span></p>` +
    `<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(title)}</h1>${body}` +
    `<p style="font-size:12px;color:#888;margin-top:24px">${escapeHtml(why)}</p></div>`
  );
}

const orderLink = (order: Order) => (siteUrl() ? `${siteUrl()}/pedidos/${order.reference}` : "");

/** Correo al cliente: pago aprobado. */
export function paidCustomerEmail(order: Order): EmailMessage | null {
  if (!order.userEmail) return null;
  const link = orderLink(order);
  const name = order.shipping.fullName.split(" ")[0] ?? "";
  return {
    to: [order.userEmail],
    subject: `Pagaste tu pedido ${order.reference}`,
    idempotencyKey: `pedido-pagado/${order.reference}`,
    html: layout(
      `¡Listo${name ? `, ${name}` : ""}! Recibimos tu pago`,
      `<p>Ahora hacemos el pedido en cada tienda a tu nombre. Te escribimos de nuevo cuando lo compremos y cuando vaya en camino.</p>` +
        itemsHtml(order) +
        `<p style="font-size:14px">Envío a: ${escapeHtml(order.shipping.address)}, ${escapeHtml(order.shipping.city)}, ${escapeHtml(order.shipping.region)}</p>` +
        (link ? `<p><a href="${escapeHtml(link)}" style="color:#12150f;font-weight:bold">Ver mi pedido</a></p>` : "") +
        `<p style="font-size:12px;color:#666">Referencia: ${escapeHtml(order.reference)}</p>`,
    ),
    text:
      `Recibimos tu pago. Ahora hacemos el pedido en cada tienda a tu nombre.\n\n${itemsText(order)}\n\n` +
      `Envío a: ${order.shipping.address}, ${order.shipping.city}, ${order.shipping.region}\n` +
      (link ? `Ver mi pedido: ${link}\n` : "") +
      `Referencia: ${order.reference}`,
  };
}

/** Correo a los admins: hay un pedido pagado por comprar. */
export function paidAdminEmail(order: Order, to = adminEmails()): EmailMessage | null {
  if (!to.length) return null;
  const panel = siteUrl() ? `${siteUrl()}/admin/pedidos` : "";
  const stores = [...new Set(order.items.map((i) => i.storeId))].join(", ");
  return {
    to,
    subject: `Nuevo pedido pagado ${order.reference}: ${formatCop(order.total)}`,
    idempotencyKey: `admin-pedido-pagado/${order.reference}`,
    html: layout(
      `Pedido pagado por comprar`,
      `<p>${escapeHtml(order.userEmail ?? "")} pagó ${formatCop(order.total)} (comisión ${formatCop(order.commission)}). Tiendas: ${escapeHtml(stores)}.</p>` +
        itemsHtml(order) +
        (panel ? `<p><a href="${escapeHtml(panel)}" style="color:#12150f;font-weight:bold">Abrir el panel de pedidos</a></p>` : ""),
    ),
    text: `${order.userEmail ?? ""} pagó ${formatCop(order.total)}. Tiendas: ${stores}.\n\n${itemsText(order)}${panel ? `\n\nPanel: ${panel}` : ""}`,
  };
}

const FULFILLMENT_COPY: Partial<Record<Fulfillment, string>> = {
  comprado: "Ya compramos tus productos en cada tienda. Te avisamos cuando vayan en camino.",
  enviado: "Tu pedido va en camino. Las tiendas despachan por separado, así que puede llegar en varios paquetes.",
  entregado: "Tu pedido figura como entregado. Si algo no llegó bien, responde este correo.",
  cancelado: "Tu pedido fue cancelado. Si no lo pediste tú, responde este correo y lo revisamos.",
};

/** Correo al cliente cuando cambia el estado de compra/envío. */
export function fulfillmentEmail(order: Order, fulfillment: Fulfillment): EmailMessage | null {
  const copy = FULFILLMENT_COPY[fulfillment];
  if (!copy || !order.userEmail) return null;
  const link = orderLink(order);
  const label = FULFILLMENT_LABEL[fulfillment];
  return {
    to: [order.userEmail],
    subject: `${label}: pedido ${order.reference}`,
    idempotencyKey: `pedido-${fulfillment}/${order.reference}`,
    html: layout(
      label,
      `<p>${escapeHtml(copy)}</p>` +
        (link ? `<p><a href="${escapeHtml(link)}" style="color:#12150f;font-weight:bold">Ver mi pedido</a></p>` : "") +
        `<p style="font-size:12px;color:#666">Referencia: ${escapeHtml(order.reference)}</p>`,
    ),
    text: `${copy}\n${link ? `Ver mi pedido: ${link}\n` : ""}Referencia: ${order.reference}`,
  };
}

/** Avisa que un pedido quedó pagado (al cliente y a los admins). Para llamar dentro de `after()`. */
export async function notifyOrderPaid(reference: string): Promise<void> {
  if (!emailConfigured()) return;
  const order = await getOrder(reference);
  if (!order || order.status !== "APPROVED") return;
  await Promise.all([paidCustomerEmail(order), paidAdminEmail(order)].filter((m) => m !== null).map((m) => sendEmail(m)));
}

/** Avisa al cliente el nuevo estado de compra/envío. Para llamar dentro de `after()`. */
export async function notifyFulfillment(reference: string, fulfillment: Fulfillment): Promise<void> {
  if (!emailConfigured()) return;
  const order = await getOrder(reference);
  const msg = order ? fulfillmentEmail(order, fulfillment) : null;
  if (msg) await sendEmail(msg);
}

/** Correo a los admins: tiendas que fallan o traen 0 productos varios días seguidos. */
export function healthAlertEmail(stores: FailingStore[], day: string, days: number, to = adminEmails()): EmailMessage | null {
  if (!stores.length || !to.length) return null;
  const panel = siteUrl() ? `${siteUrl()}/admin/salud` : "";
  const names = stores.map((s) => s.storeName).join(", ");
  const rows = stores
    .map((s) => `<li><strong>${escapeHtml(s.storeName)}</strong> (${escapeHtml(s.storeId)})${s.error ? `: ${escapeHtml(s.error)}` : ": 0 productos"}</li>`)
    .join("");
  return {
    to,
    subject: `${stores.length === 1 ? "Una tienda no responde" : `${stores.length} tiendas no responden`}: ${names}`,
    idempotencyKey: `salud-tiendas/${day}`,
    html: layout(
      "Tiendas con problemas",
      `<p>Estas tiendas fallaron o no trajeron productos ${days} días seguidos en la vitrina. Casi siempre es que cambiaron su sitio o su API: hay que revisar su conector en <code>lib/</code>.</p><ul>${rows}</ul>` +
        (panel ? `<p><a href="${escapeHtml(panel)}" style="color:#12150f;font-weight:bold">Ver la salud de las tiendas</a></p>` : ""),
    ),
    text:
      `Estas tiendas fallaron o no trajeron productos ${days} días seguidos:\n` +
      stores.map((s) => `- ${s.storeName} (${s.storeId})${s.error ? `: ${s.error}` : ": 0 productos"}`).join("\n") +
      (panel ? `\n\nPanel: ${panel}` : ""),
  };
}

/**
 * Correo al usuario: el producto que vigilaba llegó a su meta. El enlace a la tienda pasa por /api/go (cuenta el
 * clic y aplica afiliados); la clave de idempotencia evita dos correos si el job corre dos veces el mismo día.
 */
export function priceAlertEmail(alert: DueAlert, day: string): EmailMessage | null {
  if (!alert.email) return null;
  const site = siteUrl();
  const go = outboundHref(alert.url, "alerta");
  const storeLink = site && go.startsWith("/") ? `${site}${go}` : alert.url;
  const manage = site ? `${site}/alertas` : "";
  const name = alert.name?.split(" ")[0] ?? "";
  const drop = alert.createdPrice > alert.price ? alert.createdPrice - alert.price : 0;
  const title = `¡Pilas${name ? `, ${name}` : ""}! Bajó de precio`;
  return {
    to: [alert.email],
    subject: `Bajó a ${formatCop(alert.price)}: ${alert.title.slice(0, 80)}`,
    idempotencyKey: `alerta-precio/${alert.id}/${day}`,
    html: layout(
      title,
      (alert.image ? `<p><img src="${escapeHtml(alert.image)}" alt="" width="160" style="max-width:160px;border-radius:12px"></p>` : "") +
        `<p style="font-size:16px"><strong>${escapeHtml(alert.title)}</strong><br><span style="color:#666">${escapeHtml(alert.storeName)}</span></p>` +
        `<p style="font-size:14px">Hoy está a <strong style="font-size:18px">${formatCop(alert.price)}</strong>. Tu meta era ${formatCop(alert.target)}` +
        (drop ? ` y cuando creaste la alerta costaba ${formatCop(alert.createdPrice)} (${formatCop(drop)} menos).` : ".") +
        `</p><p style="font-size:13px;color:#666">Los precios cambian rápido y la tienda puede quedarse sin unidades: revísalo pronto.</p>` +
        `<p><a href="${escapeHtml(storeLink)}" style="display:inline-block;background:#12150f;color:#fff;padding:10px 16px;border-radius:10px;font-weight:bold;text-decoration:none">Ver en ${escapeHtml(alert.storeName)}</a></p>` +
        (manage ? `<p style="font-size:13px"><a href="${escapeHtml(manage)}" style="color:#12150f">Ver o cambiar mis alertas</a></p>` : ""),
      "Recibes este correo porque creaste una alerta de precio en pilas. La alerta ya se cumplió: no te volvemos a escribir por este producto a menos que le pongas otra meta.",
    ),
    text:
      `${alert.title} (${alert.storeName}) bajó a ${formatCop(alert.price)}. Tu meta era ${formatCop(alert.target)}.\n` +
      `Ver en la tienda: ${storeLink}\n` +
      (manage ? `Tus alertas: ${manage}\n` : "") +
      `La alerta ya se cumplió: no te volvemos a escribir por este producto a menos que le pongas otra meta.`,
  };
}
