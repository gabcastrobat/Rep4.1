import type { PriceInsight } from "./types";

const cop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

export function formatCop(n: number): string {
  return cop.format(Math.round(n)).replace(/ /g, " ");
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function timeAgo(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "justo ahora";
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/**
 * "12 dic" a partir de YYYY-MM-DD. Sin Intl a propósito: la tarjeta se pinta en el servidor y en el navegador, y
 * cada uno trae sus propios datos de idioma ("12 dic" o "12 de dic"); un texto distinto rompe la hidratación.
 */
export function formatDay(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1] ?? ""}`.trim();
}

/** Texto y tono de lo que dice el historial de un precio. */
export function insightText(i: PriceInsight): { text: string; tone: "good" | "warn" } {
  switch (i.kind) {
    case "lowest":
      return { text: `El precio más bajo en ${i.days} días`, tone: "good" };
    case "cheaper-before":
      return { text: `Ojo: el ${formatDay(i.day)} estuvo a ${formatCop(i.price)}`, tone: "warn" };
    case "steady":
      return { text: `Lleva ${i.days} días a este precio: el “antes” no es de ahora`, tone: "warn" };
  }
}
