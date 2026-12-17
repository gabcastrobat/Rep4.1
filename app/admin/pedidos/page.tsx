import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { OrderItems, OrderTotals, StatusPills } from "@/components/OrderParts";
import { SiteHeader } from "@/components/SiteHeader";
import { currentUser, isAdmin } from "@/lib/auth";
import { hasDatabase } from "@/lib/db";
import { notifyFulfillment } from "@/lib/email";
import { formatCop, formatDateTime } from "@/lib/format";
import { FULFILLMENT_LABEL } from "@/lib/order-status";
import { FULFILLMENTS, listAllOrders, setFulfillment, type Fulfillment } from "@/lib/orders";

export const metadata: Metadata = { title: "Pedidos · admin · pilas.", robots: { index: false } };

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

/** Panel para comprar en cada tienda los pedidos pagados. Solo para los correos de ADMIN_EMAILS. */
export default async function AdminPedidosPage() {
  await requireAdmin();
  const orders = await listAllOrders();
  const paid = orders.filter((o) => o.status === "APPROVED");
  const todo = paid.filter((o) => o.fulfillment === "pendiente").length;
  const earned = paid.reduce((n, o) => n + o.commission, 0);

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight">Pedidos</h1>
        <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
          {[
            ["Por comprar", String(todo)],
            ["Pagados", String(paid.length)],
            ["Comisión ganada", formatCop(earned)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-muted">{k}</p>
              <p className="font-display text-2xl font-bold tabular">{v}</p>
            </div>
          ))}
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
