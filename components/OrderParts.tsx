import { formatCop } from "@/lib/format";
import { FULFILLMENT_LABEL, PAYMENT_LABEL, TONE_CLASS } from "@/lib/order-status";
import type { Order } from "@/lib/orders";
import { formatRate } from "@/lib/pricing";
import { storeById } from "@/lib/stores";

export function StatusPills({ order }: { order: Order }) {
  const pay = PAYMENT_LABEL[order.status];
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${TONE_CLASS[pay.tone]}`}>{pay.label}</span>
      {order.status === "APPROVED" ? (
        <span className="rounded-full border border-line px-2.5 py-0.5 text-[11px] font-semibold">{FULFILLMENT_LABEL[order.fulfillment]}</span>
      ) : null}
    </span>
  );
}

export function OrderItems({ order, links = false }: { order: Order; links?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {order.items.map((i) => (
        <li key={`${i.productId}|${i.variantId}`} className="flex gap-3 py-3">
          <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-1 ring-1 ring-line">
            {i.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={i.image} alt="" className="size-full object-contain" />
            ) : null}
          </div>
          <div className="min-w-0 flex-1 text-sm">
            <p className="line-clamp-2 leading-snug">{i.title}</p>
            <p className="mt-0.5 text-xs text-muted">
              {storeById(i.storeId)?.name ?? i.storeId}
              {i.variantTitle && i.variantTitle !== "Única" ? ` · ${i.variantTitle}` : ""} · {i.qty} und.
              {links ? (
                <>
                  {" · "}
                  <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-2">
                    Abrir en la tienda ↗
                  </a>
                  <span className="ml-1 font-mono text-[10px]">SKU {i.variantId}</span>
                </>
              ) : null}
            </p>
          </div>
          <p className="shrink-0 text-sm font-semibold tabular">{formatCop(i.unitPrice * i.qty)}</p>
        </li>
      ))}
    </ul>
  );
}

export function OrderTotals({ order }: { order: Order }) {
  return (
    <dl className="space-y-1 border-t border-line pt-3 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted">Productos</dt>
        <dd className="tabular">{formatCop(order.subtotal)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted">Servicio pilas. ({formatRate(order.commissionRate)})</dt>
        <dd className="tabular">{formatCop(order.commission)}</dd>
      </div>
      <div className="flex items-baseline justify-between pt-1">
        <dt className="font-semibold">Total</dt>
        <dd className="font-display text-xl font-bold tabular">{formatCop(order.total)}</dd>
      </div>
    </dl>
  );
}
