import type { Deal } from "@/lib/types";
import { formatCop, insightText } from "@/lib/format";
import { isAffiliateUrl, outboundHref, outboundRel } from "@/lib/outbound";
import { AffiliateNote, useAffiliateIds } from "./AffiliateContext";
import { useCart } from "./CartContext";
import { PriceAlertButton } from "./PriceAlertButton";

export function DealCard({ deal, storeColor }: { deal: Deal; storeColor: string }) {
  const { price } = deal;
  const hasDiscount = deal.discountPct > 0 && deal.referencePrice;
  const isGame = deal.category === "juegos";
  const isBook = deal.category === "libros";
  const isFree = price.total === 0;
  const affiliateIds = useAffiliateIds();
  const cart = useCart();
  const inCart = cart.has(deal.id);
  const insight = deal.insight ? insightText(deal.insight) : null;

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-[0_12px_40px_-20px_rgba(0,0,0,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className={`relative ${isGame ? "aspect-video bg-[#0b0d0a]" : isBook ? "aspect-[4/5] bg-white" : "aspect-square bg-white"}`}>
        {deal.image ? (
          // Las imágenes vienen de CDNs distintos por tienda; <img> evita configurar cada dominio.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={deal.image}
            alt={deal.title}
            loading="lazy"
            decoding="async"
            className={`size-full transition duration-300 group-hover:scale-[1.03] motion-reduce:transition-none ${
              isGame ? "object-cover" : isBook ? "object-contain p-3 drop-shadow-[0_8px_14px_rgba(0,0,0,0.18)]" : "object-contain p-4"
            }`}
          />
        ) : (
          <div className="grid size-full place-items-center text-sm text-neutral-400">Sin imagen</div>
        )}
        <span
          className="absolute left-2 top-2 max-w-[58%] truncate rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white ring-1 ring-white/25 sm:left-3 sm:top-3"
          style={{ background: storeColor }}
        >
          <span title={deal.storeName}>{deal.storeName}</span>
        </span>
        {hasDiscount ? (
          <span className="absolute right-2 top-2 rounded-full bg-hot px-2.5 py-1 font-display text-sm font-bold text-white tabular">
            −{deal.discountPct}%
          </span>
        ) : null}
        <PriceAlertButton deal={deal} />
        {deal.badge ? (
          <span className="absolute bottom-2 left-2 rounded-full bg-lime px-2.5 py-1 text-[11px] font-bold text-[#12150f] sm:bottom-3 sm:left-3">
            {deal.badge}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <div>
          {deal.brand ? <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{deal.brand}</p> : null}
          <h3 className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug" title={deal.title}>
            {deal.title}
          </h3>
        </div>

        <div className="mt-auto">
          {hasDiscount ? (
            <p className="text-xs text-muted tabular">
              Antes <span className="line-through">{formatCop(deal.referencePrice!)}</span>
            </p>
          ) : null}
          <p className="font-display text-xl font-bold tracking-tight tabular sm:text-2xl">
            {isFree ? "Gratis" : formatCop(price.total)}
          </p>
          <p className="text-xs text-muted">
            {isFree ? (
              hasDiscount ? "Reclámalo y es tuyo para siempre" : "Juego gratuito"
            ) : (
              <>
                Total con impuestos ·{" "}
                <span className={price.ivaRate === 0 ? "font-semibold text-lime-ink" : ""}>{price.taxLabel}</span>
              </>
            )}
          </p>
          {hasDiscount ? (
            <p className="mt-1 text-xs font-semibold text-hot tabular">Ahorras {formatCop(deal.savings)}</p>
          ) : null}
          {insight ? (
            <p
              className={`mt-1.5 flex items-start gap-1 text-[11px] font-medium leading-snug tabular ${insight.tone === "good" ? "text-lime-ink" : "text-warn"}`}
              title="Según los precios que pilas. ha visto de este producto"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden className="mt-px shrink-0">
                {insight.tone === "good" ? <path d="M3 7l6 6 4-4 8 8M21 11v6h-6" /> : <path d="M12 8v5M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0" />}
              </svg>
              <span>
                <span className="sr-only">Historial de precios: </span>
                {insight.text}
              </span>
            </p>
          ) : null}
        </div>

        <details className="group/d rounded-xl bg-surface-2 text-xs">
          <summary className="flex cursor-pointer items-center justify-between px-3 py-2 font-medium select-none focus-visible:outline-2 focus-visible:outline-lime">
            <span>
              Desglose<span className="hidden sm:inline"> del precio</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden className="transition group-open/d:rotate-180">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <dl className="space-y-1 px-3 pb-3 tabular">
            <div className="flex justify-between">
              <dt className="text-muted">Precio sin IVA</dt>
              <dd>{formatCop(price.base)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">{price.ivaRate === 0 ? "IVA (excluido)" : `IVA ${Math.round(price.ivaRate * 100)} %`}</dt>
              <dd>{formatCop(price.iva)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-1 font-semibold">
              <dt>Total a pagar</dt>
              <dd>{formatCop(price.total)}</dd>
            </div>
            {price.sourceCurrency !== "COP" ? (
              <p className="pt-1 text-muted">
                1 {price.sourceCurrency} = {formatCop(price.fxRate)} (TRM del día).
              </p>
            ) : null}
            {price.taxNote ? <p className="pt-1 leading-relaxed text-muted">{price.taxNote}</p> : null}
          </dl>
        </details>

        {deal.suspicious ? (
          <p className="rounded-lg border border-warn/40 px-3 py-2 text-[11px] leading-snug text-warn">
            Descuento inusual: el precio “antes” lo reporta la tienda. Compáralo antes de comprar.
          </p>
        ) : null}

        <div className="flex gap-2">
          <a
            href={outboundHref(deal.url, "tarjeta")}
            target="_blank"
            rel={outboundRel(deal.url, affiliateIds)}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink px-3 py-2.5 text-sm font-semibold text-bg transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
          >
            <span className="sm:hidden">Ver</span>
            <span className="hidden truncate sm:inline">Ver en {deal.storeName}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden className="shrink-0">
              <path d="M7 17 17 7M8 7h9v9" />
            </svg>
          </a>
          {isFree ? null : (
            <button
              type="button"
              onClick={() => (inCart ? cart.setOpen(true) : cart.add(deal))}
              aria-label={inCart ? `${deal.title} ya está en el carrito` : `Agregar ${deal.title} al carrito`}
              title={inCart ? "En el carrito" : "Agregar al carrito"}
              className={`grid size-11 shrink-0 place-items-center rounded-xl transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                inCart ? "bg-surface-2 text-lime-ink ring-1 ring-lime-ink/40" : "bg-lime text-[#12150f] hover:brightness-95"
              }`}
            >
              {inCart ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden>
                  <path d="m5 12 5 5L20 7" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                  <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" />
                  <path d="M13 10.5v-4M11 8.5h4" />
                </svg>
              )}
            </button>
          )}
        </div>
        {isAffiliateUrl(deal.url, affiliateIds) ? <AffiliateNote className="-mt-1.5 text-center" /> : null}
      </div>
    </article>
  );
}

export function DealCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface" aria-hidden>
      <div className="skeleton aspect-square" />
      <div className="space-y-3 p-4">
        <div className="skeleton h-3 w-1/3 rounded" />
        <div className="skeleton h-4 w-full rounded" />
        <div className="skeleton h-4 w-2/3 rounded" />
        <div className="skeleton h-7 w-1/2 rounded" />
        <div className="skeleton h-10 w-full rounded-xl" />
      </div>
    </div>
  );
}
