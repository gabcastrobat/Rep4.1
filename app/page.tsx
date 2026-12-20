import type { Metadata } from "next";
import Link from "next/link";
import { DealsExplorer } from "@/components/DealsExplorer";
import { SiteHeader } from "@/components/SiteHeader";
import { getDailyDeals } from "@/lib/deals";
import { formatCop } from "@/lib/format";
import { getUsdCop } from "@/lib/fx";
import { withInsights } from "@/lib/price-history";
import { affiliateDisclosure } from "@/lib/affiliates";
import { CATEGORY_PAGES, capitalize, topicsFor } from "@/lib/seo";
import { STORES } from "@/lib/stores";
import { TAX_RULES, computerCap, mobileCap } from "@/lib/tax";
import type { SearchResult } from "@/lib/types";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// La vitrina se regenera a diario; el Schedule de Vercel la fuerza cada mañana.
export const revalidate = 86400;

export default async function Home() {
  let daily: SearchResult | null = null;
  let dailyError: string | undefined;
  try {
    daily = await withInsights(await getDailyDeals());
  } catch (e) {
    dailyError = e instanceof Error ? e.message : "Error";
  }
  const fx = await getUsdCop();
  const ivaPct = Math.round(TAX_RULES.ivaGeneral * 100);

  return (
    <div className="relative z-10">
      <SiteHeader fx={fx} active="ofertas" />

      <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <section className="mx-auto max-w-3xl pb-8 pt-6 text-center sm:pt-12">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime opacity-75 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-lime" />
            </span>
            {STORES.length} tiendas en tiempo real
          </p>
          <h1 className="mt-5 font-display text-4xl font-bold leading-[1.05] tracking-tight text-balance sm:text-6xl">
            ¡Pilas! Las mejores ofertas,{" "}
            <span className="relative whitespace-nowrap">
              <span className="relative z-10">con IVA incluido.</span>
              <span className="absolute inset-x-0 bottom-1 -z-0 h-3 bg-lime/80 sm:bottom-2 sm:h-4" aria-hidden />
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-muted text-pretty sm:text-lg">
            Tecnología, moda para mujer y hombre, libros y videojuegos de varias tiendas en un solo lugar. Cada precio en pesos colombianos, con
            el desglose de cuánto es producto y cuánto es impuesto.
          </p>
        </section>

        <DealsExplorer daily={daily} dailyError={dailyError} />

        <nav aria-labelledby="explora" className="mt-16">
          <h2 id="explora" className="font-display text-xl font-bold tracking-tight">
            Explora las ofertas por categoría
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORY_PAGES.map((c) => (
              <div key={c.slug} className="rounded-2xl border border-line bg-surface p-4">
                <Link href={`/ofertas/${c.slug}`} className="font-semibold hover:underline">
                  {c.h1}
                </Link>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {topicsFor(c.category).map((t) => (
                    <li key={t.slug}>
                      <Link
                        href={`/ofertas/${c.slug}/${t.slug}`}
                        className="block rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted hover:text-ink"
                      >
                        {capitalize(t.name)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <section id="impuestos" className="mt-20 grid gap-6 rounded-3xl border border-line bg-surface p-6 sm:p-10 md:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Cómo calculamos</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              El precio que ves es el que pagas.
            </h2>
            <p className="mt-3 text-sm text-muted">
              En Colombia las tiendas deben publicar el precio final con impuestos. Nosotros lo tomamos tal cual,
              lo pasamos a pesos si viene en otra moneda y te mostramos cuánto de ese total es IVA.
            </p>
          </div>
          <ul className="grid gap-3 text-sm sm:grid-cols-2">
            <Rule title={`IVA general ${ivaPct} %`}>
              Ropa, televisores, audífonos, consolas y casi toda la tecnología. Base = total ÷ {1 + TAX_RULES.ivaGeneral}.
            </Rule>
            <Rule title="Computadores excluidos">
              Portátiles y de escritorio de hasta {TAX_RULES.computerCapUvt} UVT ({formatCop(computerCap())}) no pagan
              IVA.
            </Rule>
            <Rule title="Libros exentos">
              Los libros no pagan IVA (art. 478 E.T.): el precio de la librería es todo producto.
            </Rule>
            <Rule title="Celulares y tabletas excluidos">
              Hasta {TAX_RULES.mobileCapUvt} UVT ({formatCop(mobileCap())}) no pagan IVA. Por encima, {ivaPct} %.
            </Rule>
            <Rule title="Juegos digitales">
              Steam y Epic cobran en pesos con el IVA del {ivaPct} % incluido. PlayStation Store cobra en dólares: lo
              pasamos con la TRM ({formatCop(fx.usdCop)}) y sumamos el {ivaPct} % de IVA que retiene tu banco.
            </Rule>
            <Rule title={`UVT ${TAX_RULES.year}: ${formatCop(TAX_RULES.uvt)}`}>
              Resolución DIAN 000238 de 2025. Precios en otra moneda se convierten con la TRM del día.
            </Rule>
          </ul>
          <p className="text-xs text-muted md:col-span-2">
            El desglose es una estimación informativa; la factura de la tienda manda. Los precios pueden cambiar y no
            incluyen envío. En compras en dólares tu banco puede usar otra tasa de cambio y cobrar comisión.{" "}
            {affiliateDisclosure("tiendas")}
          </p>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            pilas<span className="text-lime-ink">.</span> — ofertas de verdad, sin letra pequeña. ·{" "}
            <Link href="/ofertas" className="underline hover:text-ink">
              Ofertas por categoría
            </Link>{" "}
            ·{" "}
            <Link href="/terminos" className="underline hover:text-ink">
              Términos
            </Link>{" "}
            ·{" "}
            <Link href="/privacidad" className="underline hover:text-ink">
              Datos personales
            </Link>
          </p>
          <p>Tiendas: {STORES.map((s) => s.name).join(" · ")}</p>
        </div>
      </footer>
    </div>
  );
}

function Rule({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="rounded-2xl bg-surface-2 p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-muted">{children}</p>
    </li>
  );
}
