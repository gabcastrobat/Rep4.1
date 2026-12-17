import { after } from "next/server";
import { hasDatabase } from "@/lib/db";
import { notifyOrderPaid } from "@/lib/email";
import { applyTransaction } from "@/lib/orders";
import { parseTransaction, verifyEvent, wompiConfig } from "@/lib/wompi";

/**
 * POST /api/wompi/events: Wompi avisa aquí cada cambio de una transacción (configura esta URL en
 * Dashboard de Wompi → Desarrolladores → URL de eventos). Se verifica el checksum con WOMPI_EVENTS_SECRET.
 * Wompi reintenta si no recibe 200, así que lo que no se puede aplicar (otro comercio, monto distinto)
 * también responde 200 y queda en el log.
 */
export async function POST(request: Request) {
  const wompi = wompiConfig();
  if (!wompi || !hasDatabase()) return Response.json({ error: "Pagos no configurados" }, { status: 503 });

  const body = await request.json().catch(() => null);
  if (!verifyEvent(body, wompi.eventsSecret)) return Response.json({ error: "Firma inválida" }, { status: 401 });
  if (body.event !== "transaction.updated") return Response.json({ ok: true, ignored: body.event });

  const tx = parseTransaction((body.data as { transaction?: unknown } | null)?.transaction);
  if (!tx) return Response.json({ ok: true, ignored: "transacción sin forma esperada" });

  const result = await applyTransaction(tx);
  if (!result.ok) console.warn(`[wompi] ${tx.reference} (${tx.id}): ${result.reason}`);
  // Solo la transición a APPROVED (una vez por pedido: el pedido se bloquea con FOR UPDATE) manda correo.
  if (result.ok && result.changed && result.status === "APPROVED") after(() => notifyOrderPaid(tx.reference));
  return Response.json({ ok: true, result: result.ok ? result.status : result.reason });
}
