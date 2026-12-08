"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { groupByStore, itemCount, MAX_QTY, productRef, type CartItem, type CartVariant, type StoreGroup } from "@/lib/cart";
import { formatCop } from "@/lib/format";
import { formatRate } from "@/lib/pricing";
import { isAffiliateUrl, outboundHref, outboundRel } from "@/lib/outbound";
import { STORES } from "@/lib/stores";
import { useAccount } from "./AccountContext";
import { AffiliateNote, useAffiliateIds } from "./AffiliateContext";
import { useCart } from "./CartContext";

const storeColor = (id: string) => STORES.find((s) => s.id === id)?.color ?? "#444";

type VariantsState = { option: string; variants: CartVariant[] } | { error: string } | null;
/** Variantes ya pedidas, para no repetir la consulta al abrir y cerrar el carrito. */
const variantsCache = new Map<string, Promise<VariantsState>>();

function loadVariants(storeId: string, url: string): Promise<VariantsState> {
  const key = `${storeId}|${url}`;
  let p = variantsCache.get(key);
  if (!p) {
    p = fetch(`/api/variants?${new URLSearchParams({ store: storeId, url })}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) return { error: data.error ?? "No pudimos leer las tallas" };
        return data as { option: string; variants: CartVariant[] };
      })
      .catch(() => ({ error: "No pudimos leer las tallas" }));
    variantsCache.set(key, p);
  }
  return p;
}

/** Selector de talla/color (tiendas Shopify y VTEX). Si solo hay una opción disponible, la elige sola. */
function VariantPicker({ item }: { item: CartItem }) {
  const { setVariant } = useCart();
  const [state, setState] = useState<VariantsState>(null);
  const ref = productRef(item.storeId, item.url);

  useEffect(() => {
    if (!ref) return;
    let alive = true;
    loadVariants(item.storeId, item.url).then((s) => {
      if (!alive) return;
      setState(s);
      if (s && "variants" in s && !item.variantId) {
        const available = s.variants.filter((v) => v.available);
        if (available.length === 1) setVariant(item.id, available[0]);
      }
    });
    return () => {
      alive = false;
    };
  }, [ref, item.url, item.storeId, item.id, item.variantId, setVariant]);

  if (!ref) return null;
  if (!state) return <div className="skeleton mt-2 h-8 w-32 rounded-lg" aria-label="Cargando tallas" />;
  if ("error" in state) return <p className="mt-2 text-xs text-warn">{state.error}</p>;
  if (state.variants.length === 1 && state.variants[0].title === "Única") return null;

  const available = state.variants.some((v) => v.available);
  return (
    <label className="mt-2 flex items-center gap-2 text-xs">
      <span className="text-muted">{state.option}</span>
      <select
        value={item.variantId ?? ""}
        onChange={(e) => {
          const v = state.variants.find((x) => x.id === e.target.value);
          if (v) setVariant(item.id, v);
        }}
        className={`rounded-lg border bg-surface px-2 py-1.5 text-xs font-semibold ${
          item.variantId ? "border-line" : "border-hot text-hot"
        }`}
      >
        <option value="" disabled>
          {available ? "Elige…" : "Agotado"}
        </option>
        {state.variants.map((v) => (
          <option key={v.id} value={v.id} disabled={!v.available}>
            {v.title}
            {v.available ? "" : " · agotada"}
          </option>
        ))}
      </select>
    </label>
  );
}

function QtyStepper({ item }: { item: CartItem }) {
  const { setQty } = useCart();
  const btn = "grid size-7 place-items-center rounded-full text-base leading-none transition hover:bg-surface-2 disabled:opacity-30";
  return (
    <div className="inline-flex items-center rounded-full border border-line" role="group" aria-label="Cantidad">
      <button type="button" className={btn} onClick={() => setQty(item.id, item.qty - 1)} disabled={item.qty <= 1} aria-label="Quitar una">
        −
      </button>
      <span className="w-6 text-center text-xs font-semibold tabular">{item.qty}</span>
      <button type="button" className={btn} onClick={() => setQty(item.id, item.qty + 1)} disabled={item.qty >= MAX_QTY} aria-label="Agregar una">
        +
      </button>
    </div>
  );
}

function Line({ item, shopify, picker }: { item: CartItem; shopify: boolean; picker: boolean }) {
  const { remove } = useCart();
  const affiliateIds = useAffiliateIds();
  return (
    <li className="flex gap-3 py-3">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1.5 ring-1 ring-line">
        {item.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.image} alt="" loading="lazy" className="size-full object-contain" />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {item.brand ? <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{item.brand}</p> : null}
            <p className="line-clamp-2 text-sm font-medium leading-snug">{item.title}</p>
          </div>
          <button
            type="button"
            onClick={() => remove(item.id)}
            className="shrink-0 rounded-full p-1 text-muted transition hover:bg-surface-2 hover:text-ink"
            aria-label={`Quitar ${item.title}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {picker ? <VariantPicker item={item} /> : null}
        <div className="mt-2 flex items-center justify-between gap-2">
          <QtyStepper item={item} />
          <div className="text-right">
            {item.referencePrice && item.referencePrice > item.price ? (
              <p className="text-[11px] text-muted line-through tabular">{formatCop(item.referencePrice * item.qty)}</p>
            ) : null}
            <p className="font-display text-base font-bold tabular">{formatCop(item.price * item.qty)}</p>
          </div>
        </div>
        {!shopify ? (
          <a
            href={outboundHref(item.url, "carrito")}
            target="_blank"
            rel={outboundRel(item.url, affiliateIds)}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold underline decoration-lime decoration-2 underline-offset-4"
          >
            Comprar en {item.storeName} ↗
          </a>
        ) : null}
      </div>
    </li>
  );
}

function Group({ g, payInPilas }: { g: StoreGroup; payInPilas: boolean }) {
  const affiliateIds = useAffiliateIds();
  const viaPilas = payInPilas && g.payable;
  return (
    <section className="rounded-2xl border border-line bg-surface p-4" aria-label={`Productos de ${g.storeName}`}>
      <header className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold">
          <span className="size-2.5 rounded-full ring-1 ring-ink/20" style={{ background: storeColor(g.storeId) }} aria-hidden />
          {g.storeName}
        </p>
        {viaPilas ? (
          <span className="rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#12150f]">Paga en pilas.</span>
        ) : g.shopify ? (
          <span className="rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#12150f]">Pago directo</span>
        ) : (
          <span className="text-[11px] text-muted">Compra producto por producto</span>
        )}
      </header>
      <ul className="divide-y divide-line">
        {g.items.map((x) => (
          <Line key={x.id} item={x} shopify={g.shopify} picker={g.shopify || viaPilas} />
        ))}
      </ul>
      <div className="mt-1 flex items-center justify-between border-t border-line pt-3 text-sm">
        <span className="text-muted">
          Subtotal{g.savings ? <span className="ml-1 font-semibold text-hot">· ahorras {formatCop(g.savings)}</span> : null}
        </span>
        <span className="font-display text-lg font-bold tabular">{formatCop(g.total)}</span>
      </div>
      {g.shopify ? (
        g.checkoutUrl ? (
          <>
            <a
              href={outboundHref(g.checkoutUrl, "carrito")}
              target="_blank"
              rel={outboundRel(g.checkoutUrl, affiliateIds)}
              className={
                viaPilas
                  ? "mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted underline underline-offset-4 hover:text-ink"
                  : "mt-3 flex items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-bold text-bg transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
              }
            >
              {viaPilas ? `O paga directo en ${g.storeName}, sin comisión` : `Pagar en ${g.storeName} · ${formatCop(g.total)}`}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                <path d="M7 17 17 7M8 7h9v9" />
              </svg>
            </a>
            {isAffiliateUrl(g.checkoutUrl, affiliateIds) ? <AffiliateNote className="mt-1 text-center" /> : null}
          </>
        ) : viaPilas ? null : (
          <p className="mt-3 rounded-xl border border-dashed border-hot/50 px-3 py-2.5 text-center text-xs font-semibold text-hot">
            Elige talla u opción en cada producto para pagar
          </p>
        )
      ) : null}
    </section>
  );
}

/** Cajón lateral del carrito, agrupado por tienda. */
/** Resumen y botón para pagar en pilas. los productos de tiendas que se pueden cobrar aquí. */
function PayInPilas({ groups }: { groups: StoreGroup[] }) {
  const { commissionRate, user, testMode } = useAccount();
  const { setOpen } = useCart();
  const payable = groups.filter((g) => g.payable).flatMap((g) => g.items);
  if (!payable.length) return null;
  const subtotal = payable.reduce((n, x) => n + x.price * x.qty, 0);
  const commission = Math.round(subtotal * commissionRate);
  const missing = payable.filter((x) => !x.variantId).length;
  const others = groups.filter((g) => !g.payable).length;
  const href = user ? "/checkout" : `/entrar?${new URLSearchParams({ next: "/checkout" })}`;
  return (
    <div className="mb-3 rounded-2xl bg-ink p-4 text-bg">
      <p className="flex justify-between text-sm">
        <span className="opacity-70">Productos ({payable.reduce((n, x) => n + x.qty, 0)})</span>
        <span className="tabular">{formatCop(subtotal)}</span>
      </p>
      <p className="flex justify-between text-sm">
        <span className="opacity-70">Servicio pilas. ({formatRate(commissionRate)})</span>
        <span className="tabular">{formatCop(commission)}</span>
      </p>
      {missing ? (
        <p className="mt-3 rounded-xl border border-dashed border-bg/40 px-3 py-2.5 text-center text-xs font-semibold">
          Elige talla u opción en {missing === 1 ? "1 producto" : `${missing} productos`} para pagar
        </p>
      ) : (
        <Link
          href={href}
          onClick={() => setOpen(false)}
          className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-lime px-4 py-3 text-sm font-bold text-[#12150f] transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bg"
        >
          Pagar todo en pilas. · {formatCop(subtotal + commission)}
        </Link>
      )}
      <p className="mt-2 text-[11px] leading-relaxed opacity-70">
        Un solo pago con Wompi (tarjeta, PSE, Nequi) y nosotros hacemos el pedido en cada tienda.
        {others ? (others === 1 ? " La otra tienda se paga directo allá." : ` Las otras ${others} tiendas se pagan directo allá.`) : ""}
        {testMode ? " Modo prueba: no se cobra plata real." : ""}
      </p>
    </div>
  );
}

export function CartDrawer() {
  const { items, open, setOpen, clear } = useCart();
  const { payEnabled } = useAccount();
  const panelRef = useRef<HTMLDivElement>(null);
  const groups = groupByStore(items);
  const total = groups.reduce((n, g) => n + g.total, 0);
  const savings = groups.reduce((n, g) => n + g.savings, 0);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        className={`absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity motion-reduce:transition-none ${open ? "opacity-100" : "opacity-0"}`}
        onClick={() => setOpen(false)}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Carrito"
        tabIndex={-1}
        inert={!open}
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-bg shadow-[-20px_0_60px_-30px_rgba(0,0,0,0.5)] outline-none transition-transform duration-300 motion-reduce:transition-none ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="font-display text-xl font-bold tracking-tight">Tu carrito</p>
            <p className="text-xs text-muted tabular">
              {itemCount(items)} {itemCount(items) === 1 ? "producto" : "productos"} · {groups.length}{" "}
              {groups.length === 1 ? "tienda" : "tiendas"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid size-9 place-items-center rounded-full border border-line transition hover:border-ink/40"
            aria-label="Cerrar carrito"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        {items.length ? (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {groups.map((g) => (
                <Group key={g.storeId} g={g} payInPilas={payEnabled} />
              ))}
              <button type="button" onClick={clear} className="w-full py-2 text-xs text-muted underline underline-offset-4 hover:text-ink">
                Vaciar carrito
              </button>
            </div>
            <footer className="border-t border-line bg-surface px-5 py-4">
              {payEnabled ? <PayInPilas groups={groups} /> : null}
              {savings ? (
                <p className="flex justify-between text-sm">
                  <span className="text-muted">Te ahorras</span>
                  <span className="font-semibold text-hot tabular">{formatCop(savings)}</span>
                </p>
              ) : null}
              <p className="flex items-baseline justify-between">
                <span className="text-sm font-semibold">Total con IVA</span>
                <span className="font-display text-2xl font-bold tabular">{formatCop(total)}</span>
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {payEnabled
                  ? "Precios de la vitrina: al pagar en pilas. los confirmamos en vivo con cada tienda. El envío no va incluido: si la tienda lo cobra, te avisamos antes de comprar."
                  : "Pagas directo en cada tienda: pilas. no cobra ni ve tus datos de pago. Precios de la vitrina; la tienda confirma el valor final y el envío."}
              </p>
            </footer>
          </>
        ) : (
          <div className="grid flex-1 place-items-center px-8 text-center">
            <div>
              <p className="font-display text-lg font-semibold">Tu carrito está vacío</p>
              <p className="mt-1 text-sm text-muted">
                {payEnabled
                  ? "Junta ofertas de Gef, Studio F, Panamericana y muchas más, y págalas todas en un solo pago con pilas."
                  : "Junta ofertas de varias tiendas y paga cada grupo en su tienda. En Gef, Punto Blanco, Agua Bendita y las demás tiendas Shopify pasas directo al checkout con tu talla."}
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="mt-4 rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-[#12150f]"
              >
                Ver ofertas
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
