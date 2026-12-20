import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { AutoRefresh, ClearPaidItems } from "@/components/OrderClient";
import { OrderItems, OrderTotals, StatusPills } from "@/components/OrderParts";
import { SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth";
import { hasDatabase } from "@/lib/db";
import { emailConfigured, notifyOrderPaid } from "@/lib/email";
import { formatDateTime } from "@/lib/format";
import { applyTransaction, getOrder } from "@/lib/orders";
import { fetchTransaction, wompiConfig } from "@/lib/wompi";

export const metadata: Metadata = { title: "Tu pedido · pilas.", robots: { index: false } };

const HEADLINE = {
  APPROVED: ["¡Listo, pagaste!", "Ahora hacemos el pedido en cada tienda a tu nombre."],
  PENDING: ["Esperando la confirmación…", "Wompi está confirmando tu pago. Esta página se actualiza sola."],
  DECLINED: ["El pago no pasó", "No se cobró nada. Puedes intentarlo otra vez desde el carrito."],
  VOIDED: ["Pago anulado", "No se cobró nada. Puedes intentarlo otra vez desde el carrito."],
  ERROR: ["Hubo un error en el pago", "No se cobró nada. Intenta otra vez o con otro medio de pago."],
  EXPIRED: ["Este pedido venció", "Pasó un día sin que se completara el pago y no se cobró nada. Puedes pagar otra vez desde el carrito."],
} as const;

export default async function PedidoPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ reference }, sp] = await Promise.all([params, searchParams]);
  const user = await currentUser();
  if (!user) redirect(`/entrar?${new URLSearchParams({ next: `/pedidos/${reference}` })}`);
  if (!hasDatabase() || !/^PIL-[A-Z0-9-]{4,40}$/.test(reference)) notFound();

  // Al volver de Wompi llega `?id=<transacción>`: se consulta en Wompi sin esperar el aviso.
  const wompi = wompiConfig();
  const txId = typeof sp.id === "string" ? sp.id : undefined;
  if (wompi && txId) {
    const tx = await fetchTransaction(wompi, txId).catch(() => null);
    if (tx?.reference === reference) {
      const result = await applyTransaction(tx);
      if (result.ok && result.changed && result.status === "APPROVED") after(() => notifyOrderPaid(reference));
    }
  }

  const order = await getOrder(reference, user.id);
  if (!order) notFound();
  const [title, base] = HEADLINE[order.status];
  // Solo se promete el correo si de verdad sale (RESEND_API_KEY y EMAIL_FROM configurados).
  const subtitle = order.status === "APPROVED" && emailConfigured() ? `${base} Te avisamos al correo cada paso.` : base;

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pb-20 sm:px-6">
        {order.status === "APPROVED" ? <ClearPaidItems ids={order.items.map((i) => i.productId)} /> : null}
        {order.status === "PENDING" ? <AutoRefresh /> : null}
        <Link href="/pedidos" className="text-sm text-muted hover:text-ink">
          ← Mis pedidos
        </Link>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-muted">{subtitle}</p>

        <section className="mt-6 rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusPills order={order} />
            <p className="text-xs text-muted">
              <span className="font-mono">{order.reference}</span> · {formatDateTime(order.createdAt)}
            </p>
          </div>
          <div className="mt-3">
            <OrderItems order={order} />
          </div>
          <OrderTotals order={order} />
          <div className="mt-4 rounded-2xl bg-surface-2 p-4 text-sm">
            <p className="font-semibold">Envío a</p>
            <p className="text-muted">
              {order.shipping.fullName} · {order.shipping.phone}
              <br />
              {order.shipping.address}, {order.shipping.city}, {order.shipping.region}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
