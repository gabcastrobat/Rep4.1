import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { AdminNav } from "@/components/AdminNav";
import { OrderItems, OrderTotals, StatusPills } from "@/components/OrderParts";
import { SiteHeader } from "@/components/SiteHeader";
import { currentUser, isAdmin } from "@/lib/auth";
import { runPendingOrders } from "@/lib/daily-ops";
import { hasDatabase } from "@/lib/db";
import { notifyFulfillment } from "@/lib/email";
import { formatCop, formatDateTime } from "@/lib/format";
import { orderMargin, parseCop, paymentFee, summarizeMargins } from "@/lib/margin";
import { FULFILLMENT_LABEL } from "@/lib/order-status";
import { FULFILLMENTS, listAllOrders, setFulfillment, setItemPurchase, type Fulfillment, type Order } from "@/lib/orders";

export const metadata: Metadata = { title: "Pedidos · admin · pilas.", robots: { index: false } };

/** Pesos con signo menos tipográfico: "−$ 745". */
const money = (n: number) => (n < 0 ? `−${formatCop(-n)}` : formatCop(n));

async function requireAdmin() {
  const user = await currentUser();
  if (!user || !isAdmin(user.email) || !hasDatabase()) notFound();
  return user;
}

async function updateFulfillment(formData: FormData) {
  "use server";
  await requireAdmin();
  const reference = String(formData.get("reference") ?? "");
  const value = String(formData.get("fulfillment") ?? "") as Fulfillment;
  if (!FULFILLMENTS.includes(value)) return;
  // Si de verdad cambió, se le avisa al cliente por correo.
  if (await setFulfillment(reference, value)) after(() => notifyFulfillment(reference, value));
  revalidatePath("/admin/pedidos");
}

async function updatePurchase(formData: FormData) {
  "use server";
  await requireAdmin();
  const itemId = Number(formData.get("itemId"));
  const cost = parseCop(String(formData.get("cost") ?? ""));
  const ref = String(formData.get("storeOrderRef") ?? "").trim().slice(0, 80) || null;
  if (!Number.isSafeInteger(itemId) || itemId <= 0 || Number.isNaN(cost)) {
    redirect("/admin/pedidos?error=costo");
  }
  await setItemPurchase(itemId, cost, ref);
  revalidatePath("/admin/pedidos");
}

async function checkPending() {
  "use server";
  await requireAdmin();
  const r = await runPendingOrders();
  revalidatePath("/admin/pedidos");
  const q = new URLSearchParams({
    revisados: String(r?.checked ?? 0),
    pagados: String(r?.approved.length ?? 0),
    vencidos: String(r?.expired ?? 0),
    wompi: r?.queriedWompi ? "1" : "0",
  });
  redirect(`/admin/pedidos?${q}`);
}

/** Panel para comprar en cada tienda los pedidos pagados. Solo para los correos de ADMIN_EMAILS. */
export default async function AdminPedidosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const orders = await listAllOrders();
  const fee = paymentFee();
  const paid = orders.filter((o) => o.status === "APPROVED");
  const todo = paid.filter((o) => o.fulfillment === "pendiente").length;
  const pendingPay = orders.filter((o) => o.status === "PENDING").length;
  const summary = summarizeMargins(orders, fee);
  const diff = summary.margin - summary.expected;

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <AdminNav active="pedidos" />
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight">Pedidos</h1>

        {sp.error === "costo" ? (
          <p className="mt-3 rounded-xl bg-hot/10 px-3 py-2 text-sm font-semibold text-hot">
            Ese costo no es un número. Escríbelo en pesos, sin decimales: 120000 o $ 120.000.
          </p>
        ) : null}
        {typeof sp.revisados === "string" ? (
          <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
            {sp.wompi === "1" ? `Consultados en Wompi: ${sp.revisados} · ` : "Sin WOMPI_PRIVATE_KEY no se consulta Wompi. "}
            pagados: {sp.pagados} · vencidos: {sp.vencidos}
          </p>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ["Por comprar", String(todo)],
            ["Pagados", String(paid.length)],
            ["Margen real", money(summary.margin), `${summary.complete} ${summary.complete === 1 ? "pedido con costos" : "pedidos con costos"}`],
            [
              "vs. lo esperado",
              `${diff > 0 ? "+" : ""}${money(diff)}`,
              summary.pending ? `${summary.pending} sin costo registrado` : "cambios de precio en las tiendas",
            ],
          ].map(([k, v, note]) => (
            <div key={k} className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-muted">{k}</p>
              <p className="font-display text-2xl font-bold tabular">{v}</p>
              {note ? <p className="mt-0.5 text-[11px] text-muted">{note}</p> : null}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <p>
            Margen = total cobrado − lo pagado en las tiendas − pasarela.{" "}
            {fee.configured
              ? `Pasarela: ${(fee.rate * 100).toLocaleString("es-CO")} % + ${formatCop(fee.fixed)} por pago.`
              : "Sin PAYMENT_FEE_RATE ni PAYMENT_FEE_FIXED_COP: el margen no descuenta la comisión de Wompi."}
          </p>
          <form action={checkPending}>
            <button type="submit" className="rounded-lg border border-line px-3 py-1.5 font-semibold text-ink hover:border-ink/40">
              Revisar pagos pendientes{pendingPay ? ` (${pendingPay})` : ""}
            </button>
          </form>
        </div>

        <ul className="mt-6 space-y-4">
          {orders.map((o) => (
            <li key={o.id} className="rounded-3xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusPills order={o} />
                <p className="text-xs text-muted">
                  <span className="font-mono">{o.reference}</span> · {formatDateTime(o.createdAt)} · {o.userEmail}
                  {o.paymentMethod ? ` · ${o.paymentMethod}` : ""}
                  {o.termsVersion ? ` · términos ${o.termsVersion}` : ""}
                </p>
              </div>
              <div className="mt-2">
                <OrderItems order={o} links />
              </div>
              <OrderTotals order={o} />
              {o.status === "APPROVED" ? <Purchases order={o} fee={fee} /> : null}
              <div className="mt-3 flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-surface-2 p-4 text-sm">
                <p>
                  <span className="font-semibold">{o.shipping.fullName}</span> · CC {o.shipping.legalId} · {o.shipping.phone}
                  <br />
                  {o.shipping.address}, {o.shipping.city}, {o.shipping.region}
                  {o.shipping.notes ? (
                    <>
                      <br />
                      <span className="text-muted">Notas: {o.shipping.notes}</span>
                    </>
                  ) : null}
                </p>
                {o.status === "APPROVED" ? (
                  <form action={updateFulfillment} className="flex items-center gap-2">
                    <input type="hidden" name="reference" value={o.reference} />
                    <select name="fulfillment" defaultValue={o.fulfillment} className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-semibold">
                      {FULFILLMENTS.map((f) => (
                        <option key={f} value={f}>
                          {FULFILLMENT_LABEL[f]}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-bg">
                      Guardar
                    </button>
                  </form>
                ) : (
                  <p className="text-xs text-muted">Sin pagar: no comprar todavía</p>
                )}
              </div>
            </li>
          ))}
        </ul>
        {!orders.length ? <p className="mt-6 text-muted">Todavía no hay pedidos.</p> : null}
      </main>
    </div>
  );
}

/** Lo que de verdad se pagó en cada tienda, y el margen real del pedido. */
function Purchases({ order, fee }: { order: Order; fee: ReturnType<typeof paymentFee> }) {
  const m = orderMargin(order, fee);
  return (
    <div className="mt-3 rounded-2xl border border-dashed border-line p-4 text-sm">
      <p className="font-semibold">Compra en las tiendas</p>
      <ul className="mt-2 space-y-2">
        {order.items.map((i) => (
          <li key={i.id}>
            <form action={updatePurchase} className="flex flex-wrap items-center gap-2 text-xs">
              <input type="hidden" name="itemId" value={i.id} />
              <span className="min-w-0 flex-1 truncate" title={i.title}>
                {i.title} <span className="text-muted">({formatCop(i.unitPrice * i.qty)} cobrado)</span>
              </span>
              <label className="flex items-center gap-1">
                <span className="text-muted">Pagaste</span>
                <input
                  name="cost"
                  inputMode="numeric"
                  defaultValue={i.purchaseCost ?? ""}
                  placeholder="$"
                  aria-label={`Lo que pagaste en la tienda por ${i.title}`}
                  className="w-24 rounded-lg border border-line bg-bg px-2 py-1 tabular"
                />
              </label>
              <label className="flex items-center gap-1">
                <span className="text-muted">Pedido tienda</span>
                <input
                  name="storeOrderRef"
                  defaultValue={i.storeOrderRef ?? ""}
                  aria-label={`Número de pedido en la tienda para ${i.title}`}
                  className="w-28 rounded-lg border border-line bg-bg px-2 py-1 font-mono"
                />
              </label>
              <button type="submit" className="rounded-lg bg-ink px-2.5 py-1 font-bold text-bg">
                Guardar
              </button>
            </form>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs">
        {m.margin === null ? (
          <span className="text-muted">
            Falta el costo de {m.missing} {m.missing === 1 ? "producto" : "productos"} para calcular el margen. Esperado:{" "}
            {money(m.expected)}.
          </span>
        ) : (
          <>
            Pagado en tiendas {formatCop(m.cost ?? 0)} · pasarela {formatCop(m.fee)} ·{" "}
            <span className={`font-bold ${m.margin < 0 ? "text-hot" : ""}`}>margen real {money(m.margin)}</span>{" "}
            <span className="text-muted">(esperado {money(m.expected)})</span>
          </>
        )}
      </p>
    </div>
  );
}
