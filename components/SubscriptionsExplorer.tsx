"use client";

import { useMemo, useState } from "react";
import { formatCop } from "@/lib/format";
import { isAffiliateUrl, outboundHref, outboundRel } from "@/lib/outbound";
import { AffiliateNote, useAffiliateIds } from "./AffiliateContext";
import {
  SUB_CATEGORIES,
  activeOffers,
  cheapestPerPerson,
  isOfferActive,
  perPerson,
  planBreakdown,
  type SubCategory,
  type SubService,
} from "@/lib/subscriptions";

type Sort = "persona" | "precio" | "nombre";

function shortDay(iso: string): string {
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${iso}T12:00:00Z`))
    .replace(" de ", " ")
    .replace(".", "");
}

function cheapestPrice(s: SubService): number {
  const v = s.plans.map((p) => p.priceCop).filter((x): x is number => x !== null);
  return v.length ? Math.min(...v) : Number.POSITIVE_INFINITY;
}

export function SubscriptionsExplorer({ today, services: all }: { today: string; services: SubService[] }) {
  const affiliateIds = useAffiliateIds();
  const [cat, setCat] = useState<SubCategory | "todas">("todas");
  const [sort, setSort] = useState<Sort>("persona");
  const [onlyOffers, setOnlyOffers] = useState(false);

  const offers = useMemo(() => activeOffers(today, all), [today, all]);

  const services = useMemo(() => {
    let list = all.filter((s) => cat === "todas" || s.category === cat);
    if (onlyOffers) list = list.filter((s) => s.plans.some((p) => isOfferActive(p.offer, today)));
    const key = (s: SubService) =>
      sort === "persona" ? cheapestPerPerson(s) ?? Number.POSITIVE_INFINITY : sort === "precio" ? cheapestPrice(s) : 0;
    return [...list].sort((a, b) => (sort === "nombre" ? a.name.localeCompare(b.name) : key(a) - key(b)));
  }, [all, cat, sort, onlyOffers, today]);

  const familyPlans = useMemo(
    () =>
      all.flatMap((s) => s.plans.filter((p) => p.members > 1 && p.priceCop !== null).map((p) => ({ s, p })))
        .sort((a, b) => perPerson(a.p)! - perPerson(b.p)!),
    [all],
  );

  return (
    <>
      {/* Ofertas vigentes */}
      <section aria-labelledby="ofertas-subs">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">En oferta hoy</p>
            <h2 id="ofertas-subs" className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Pruebas gratis y descuentos vigentes
            </h2>
          </div>
          <p className="hidden text-sm text-muted sm:block">{offers.length} ofertas</p>
        </div>
        {offers.length ? (
          <div className="mt-5 flex snap-x gap-3 overflow-x-auto pb-2">
            {offers.map(({ service, plan, offer }) => (
              <a
                key={`${service.id}-${plan.name}`}
                href={outboundHref(service.url, "oferta-sub")}
                target="_blank"
                rel={outboundRel(service.url, affiliateIds)}
                className="group relative flex w-64 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface p-4 transition hover:border-ink/30"
              >
                <span className="absolute inset-x-0 top-0 h-1" style={{ background: service.color }} aria-hidden />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">{service.name}</p>
                  <p className="mt-1 font-semibold">{plan.name}</p>
                  <p className="mt-2 inline-block rounded-full bg-lime px-2.5 py-1 text-xs font-bold text-[#12150f]">
                    {offer.label}
                  </p>
                </div>
                <div className="mt-4 text-sm">
                  {plan.priceCop !== null ? (
                    <p className="text-muted">
                      Después <span className="font-semibold text-ink tabular">{formatCop(plan.priceCop)}</span> / mes
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-muted">
                    {offer.until ? `Hasta el ${shortDay(offer.until)}` : "Sin fecha de fin publicada"} · Ver en {service.name} ↗
                  </p>
                  {isAffiliateUrl(service.url, affiliateIds) ? <AffiliateNote className="mt-1" /> : null}
                </div>
              </a>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">Hoy no hay ofertas vigentes en los servicios que seguimos.</p>
        )}
      </section>

      {/* Controles */}
      <section className="mt-12" aria-labelledby="todas-subs">
        <h2 id="todas-subs" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          Todos los planes
        </h2>
        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tipo de servicio">
            {[{ id: "todas" as const, label: "Todas" }, ...SUB_CATEGORIES].map((c) => {
              const active = cat === c.id;
              return (
                <button
                  key={c.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCat(c.id)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    active ? "bg-ink text-bg" : "border border-line bg-surface hover:border-ink/40"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyOffers}
                onChange={(e) => setOnlyOffers(e.target.checked)}
                className="size-4 accent-[var(--lime-ink)]"
              />
              Solo con oferta
            </label>
            <label className="sr-only" htmlFor="sub-sort">
              Ordenar
            </label>
            <select
              id="sub-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="rounded-xl border border-line bg-surface px-3 py-2 text-sm"
            >
              <option value="persona">Más barato por persona</option>
              <option value="precio">Plan más barato</option>
              <option value="nombre">Nombre (A-Z)</option>
            </select>
          </div>
        </div>

        <div className="mt-6 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((s) => (
            <ServiceCard key={s.id} service={s} today={today} />
          ))}
        </div>
      </section>

      {/* Análisis de planes familiares */}
      <section className="mt-16" aria-labelledby="familiares">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Planes familiares</p>
        <h2 id="familiares" className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
          Cuánto sale por persona si llenan el plan
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Precio mensual dividido entre todas las cuentas que incluye. Cada servicio pone sus reglas: la mayoría exige
          que las personas vivan en el mismo hogar o sean parte del grupo familiar.
        </p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Plan</th>
                <th className="hidden px-4 py-3 font-semibold sm:table-cell">Personas</th>
                <th className="hidden px-4 py-3 text-right font-semibold sm:table-cell">Total al mes</th>
                <th className="px-4 py-3 text-right font-semibold">Por persona</th>
              </tr>
            </thead>
            <tbody>
              {familyPlans.map(({ s, p }, i) => (
                <tr key={`${s.id}-${p.name}`} className="border-t border-line">
                  <td className="px-4 py-3">
                    <span className="mr-2 inline-block size-2 rounded-full align-middle" style={{ background: s.color }} aria-hidden />
                    <span className="font-semibold">{s.name}</span> <span className="text-muted">{p.name}</span>
                    {i === 0 ? (
                      <span className="ml-2 rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-[#12150f]">
                        El más barato
                      </span>
                    ) : null}
                    <span className="block text-xs text-muted sm:hidden">
                      {p.members} personas · {formatCop(p.priceCop!)} al mes
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 tabular sm:table-cell">{p.members}</td>
                  <td className="hidden px-4 py-3 text-right tabular sm:table-cell">{formatCop(p.priceCop!)}</td>
                  <td className="px-4 py-3 text-right font-display text-base font-bold tabular">{formatCop(perPerson(p)!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function ServiceCard({ service: s, today }: { service: SubService; today: string }) {
  const affiliateIds = useAffiliateIds();
  const affiliate = isAffiliateUrl(s.url, affiliateIds);
  const lankAffiliate = s.lankUrl ? isAffiliateUrl(s.lankUrl, affiliateIds) : false;
  return (
    <article className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white" style={{ background: s.color }}>
        <h3 className="font-display text-lg font-bold">{s.name}</h3>
        <span className="rounded-full bg-black/25 px-2 py-0.5 text-[11px] font-semibold">
          {SUB_CATEGORIES.find((c) => c.id === s.category)?.label}
        </span>
      </div>

      <ul className="divide-y divide-line">
        {s.plans.map((p) => {
          const offer = isOfferActive(p.offer, today) ? p.offer : undefined;
          const each = p.members > 1 ? perPerson(p) : null;
          return (
            <li key={p.name} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{p.name}</p>
                {p.detail ? <p className="text-xs text-muted">{p.detail}</p> : null}
                {offer ? (
                  <p className="mt-1 inline-block rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-[#12150f]">
                    {offer.label}
                    {offer.until ? ` · hasta ${shortDay(offer.until)}` : ""}
                  </p>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                {p.priceCop !== null ? (
                  <>
                    <p className="font-display text-lg font-bold tabular">{formatCop(p.priceCop)}</p>
                    <p className="text-[11px] text-muted">
                      {p.priceUsd !== undefined ? `US$${p.priceUsd} + IVA, estimado` : "al mes, IVA incl."}
                    </p>
                    {each ? (
                      <p className="mt-0.5 text-xs font-semibold text-lime-ink tabular">
                        {formatCop(each)} c/u entre {p.members}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-xs text-muted">Precio en la tienda</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <details className="group/d mx-4 mb-3 rounded-xl bg-surface-2 text-xs">
        <summary className="flex cursor-pointer items-center justify-between px-3 py-2 font-medium select-none">
          Desglose de IVA y reglas
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden className="transition group-open/d:rotate-180">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <div className="space-y-2 px-3 pb-3">
          <dl className="space-y-1 tabular">
            {s.plans.map((p) => {
              const b = planBreakdown(p);
              return b ? (
                <div key={p.name} className="flex justify-between gap-2">
                  <dt className="text-muted">{p.name}</dt>
                  <dd>
                    {formatCop(b.base)} + IVA {formatCop(b.iva)}
                  </dd>
                </div>
              ) : null;
            })}
          </dl>
          <p className="text-muted">{s.sharing}</p>
        </div>
      </details>

      <div className="mt-auto flex flex-wrap gap-2 px-4 pb-4">
        <a
          href={outboundHref(s.url, "plan")}
          target="_blank"
          rel={outboundRel(s.url, affiliateIds)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-bg transition hover:opacity-90"
        >
          Suscribirme ↗
        </a>
        {s.lankUrl ? (
          <a
            href={outboundHref(s.lankUrl, "lank")}
            target="_blank"
            rel={outboundRel(s.lankUrl, affiliateIds)}
            title="Lank permite compartir el costo con otras personas. Opera en Chile, México y Perú; no está confirmado en Colombia."
            className="inline-flex items-center justify-center rounded-xl border border-line px-4 py-2.5 text-sm font-semibold transition hover:border-ink/40"
          >
            Compartir en Lank ↗
          </a>
        ) : null}
      </div>
      <p className="px-4 pb-4 text-[11px] text-muted">
        {s.source.official ? "Precio oficial" : "Precio de referencia, confírmalo en la tienda"} · verificado el{" "}
        {shortDay(s.source.checkedAt)} ·{" "}
        <a href={s.source.url} target="_blank" rel="noopener noreferrer" className="underline">
          fuente
        </a>
        {s.lankUrl ? " · Lank no está confirmado en Colombia" : ""}
        {affiliate && lankAffiliate
          ? " · Los dos enlaces son de afiliado"
          : affiliate
            ? " · Enlace de afiliado"
            : lankAffiliate
              ? " · El enlace a Lank es de afiliado"
              : ""}
      </p>
    </article>
  );
}
