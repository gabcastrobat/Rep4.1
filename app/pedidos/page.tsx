import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusPills } from "@/components/OrderParts";
import { SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth";
import { hasDatabase } from "@/lib/db";
import { formatCop, formatDateTime } from "@/lib/format";
import { listOrders } from "@/lib/orders";

export const metadata: Metadata = { title: "Mis pedidos · pilas.", robots: { index: false } };

export default async function PedidosPage() {
  const user = await currentUser();
  if (!user) redirect("/entrar?next=/pedidos");
  const orders = hasDatabase() ? await listOrders(user.id) : [];

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pb-20 sm:px-6">
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight">Mis pedidos</h1>
        {orders.length ? (
          <ul className="mt-6 space-y-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/pedidos/${o.reference}`}
                  className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-ink/40"
                >
                  <div className="flex -space-x-3">
                    {o.items.slice(0, 3).map((i) => (
                      <span key={`${i.productId}|${i.variantId}`} className="grid size-12 place-items-center overflow-hidden rounded-xl bg-white p-1 ring-2 ring-surface">
                        {i.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={i.image} alt="" className="size-full object-contain" />
                        ) : null}
                      </span>
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <StatusPills order={o} />
                    <p className="mt-1 truncate text-sm">
                      {o.items.length} {o.items.length === 1 ? "producto" : "productos"} · {formatDateTime(o.createdAt)}
                    </p>
                    <p className="font-mono text-[11px] text-muted">{o.reference}</p>
                  </div>
                  <p className="font-display text-lg font-bold tabular">{formatCop(o.total)}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-8 rounded-3xl border border-dashed border-line p-8 text-center">
            <p className="font-display text-xl font-semibold">Todavía no tienes pedidos</p>
            <p className="mt-1 text-sm text-muted">Junta ofertas en el carrito y págalas todas en un solo pago.</p>
            <Link href="/" className="mt-4 inline-block rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-[#12150f]">
              Ver ofertas
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
