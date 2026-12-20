import Link from "next/link";
import { affiliateDisclosure } from "@/lib/affiliates";
import { formatDateTime } from "@/lib/format";
import { CATEGORY_PAGES, capitalize, jsonLd, type TopicPage } from "@/lib/seo";
import type { Category, Deal } from "@/lib/types";
import { DealGrid } from "./DealGrid";
import { SiteHeader } from "./SiteHeader";

interface Props {
  /** Migas de pan desde la portada: [nombre, ruta]. */
  crumbs: [string, string][];
  h1: string;
  intro: string;
  category: Category;
  topics: TopicPage[];
  activeTopic?: string;
  deals: Deal[];
  fetchedAt?: string;
  /** Enlace a la búsqueda completa en la portada. */
  moreHref: string;
  structuredData: object[];
  error?: string;
}

/** Esqueleto común de las páginas de /ofertas: se arman en el servidor para que los buscadores vean las ofertas. */
export function OffersPage({ crumbs, h1, intro, category, topics, activeTopic, deals, fetchedAt, moreHref, structuredData, error }: Props) {
  return (
    <div className="relative z-10">
      {structuredData.map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(d) }} />
      ))}
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <nav aria-label="Migas de pan" className="pt-2 text-xs text-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            {crumbs.map(([name, href], i) => (
              <li key={href} className="flex items-center gap-1.5">
                {i > 0 ? <span aria-hidden>›</span> : null}
                {i < crumbs.length - 1 ? (
                  <Link href={href} className="hover:text-ink hover:underline">
                    {name}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-ink">
                    {name}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>

        <header className="max-w-3xl pb-6 pt-4">
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance sm:text-5xl">{h1}</h1>
          <p className="mt-3 text-sm text-muted text-pretty sm:text-base">{intro}</p>
          {fetchedAt ? <p className="mt-2 text-xs text-muted">Precios revisados el {formatDateTime(fetchedAt)}.</p> : null}
        </header>

        <nav aria-label="Categorías" className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <ul className="flex gap-2">
            {CATEGORY_PAGES.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/ofertas/${c.slug}`}
                  aria-current={c.category === category && !activeTopic ? "page" : undefined}
                  className={`block whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                    c.category === category ? "border-ink bg-ink text-bg" : "border-line bg-surface hover:border-ink/40"
                  }`}
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {topics.length ? (
          <nav aria-label="Temas" className="-mx-4 mt-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <ul className="flex flex-wrap gap-1.5">
              {topics.map((t) => (
                <li key={t.slug}>
                  <Link
                    href={`/ofertas/${t.category}/${t.slug}`}
                    aria-current={t.slug === activeTopic ? "page" : undefined}
                    className={`block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium transition ${
                      t.slug === activeTopic ? "bg-lime text-[#12150f]" : "bg-surface-2 text-muted hover:text-ink"
                    }`}
                  >
                    {capitalize(t.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <section className="mt-6" aria-label="Ofertas">
          {deals.length ? (
            <DealGrid deals={deals} />
          ) : (
            <div className="rounded-3xl border border-dashed border-line p-8 text-center">
              <p className="font-display text-xl font-semibold">{error ? "Las tiendas no respondieron" : "Hoy no hay ofertas aquí"}</p>
              <p className="mt-1 text-sm text-muted">Prueba la búsqueda en vivo, que consulta todas las tiendas en este momento.</p>
            </div>
          )}
          <p className="mt-8 text-center">
            <Link href={moreHref} className="inline-block rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-[#12150f] hover:brightness-95">
              Buscar más en vivo
            </Link>
          </p>
        </section>

        <p className="mt-12 text-xs text-muted">
          Precios con IVA incluido tomados de cada tienda; pueden cambiar y no incluyen envío. El desglose de impuestos es una estimación
          informativa: la factura de la tienda manda. {affiliateDisclosure("tiendas")}
        </p>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap gap-x-3 gap-y-1 px-4 py-6 text-xs text-muted sm:px-6">
          <span>
            pilas<span className="text-lime-ink">.</span> — ofertas de verdad, sin letra pequeña.
          </span>
          <Link href="/ofertas" className="underline hover:text-ink">
            Todas las categorías
          </Link>
          <Link href="/terminos" className="underline hover:text-ink">
            Términos
          </Link>
          <Link href="/privacidad" className="underline hover:text-ink">
            Datos personales
          </Link>
        </div>
      </footer>
    </div>
  );
}
