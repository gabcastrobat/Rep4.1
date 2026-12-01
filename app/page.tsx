import { DealsExplorer } from "@/components/DealsExplorer";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getDailyDeals } from "@/lib/deals";
import { formatCop } from "@/lib/format";
import { getUsdCop } from "@/lib/fx";
import { STORES } from "@/lib/stores";
import { TAX_RULES, computerCap, mobileCap } from "@/lib/tax";
import type { SearchResult } from "@/lib/types";

// La vitrina se regenera a diario; el Schedule de Vercel la fuerza cada mañana.
export const revalidate = 86400;

export default async function Home() {
  let daily: SearchResult | null = null;
  let dailyError: string | undefined;
  try {
    daily = await getDailyDeals();
  } catch (e) {
    dailyError = e instanceof Error ? e.message : "Error";
  }
  const fx = await getUsdCop();
  const ivaPct = Math.round(TAX_RULES.ivaGeneral * 100);

  return (
    <div className="relative z-10">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6">
        <a href="/" className="font-display text-2xl font-bold tracking-tight">
          pilas<span className="text-lime-ink">.</span>
        </a>
        <div className="flex items-center gap-3">
          <span
            className="hidden rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted sm:inline tabular"
            title={`Fuente: ${fx.source} · ${fx.date}`}
          >
            Dólar hoy <span className="font-semibold text-ink">{formatCop(fx.usdCop)}</span>
          </span>
          <ThemeToggle />
        </div>
      </header>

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
            Tecnología, ropa y videojuegos de varias tiendas en un solo lugar. Cada precio en pesos colombianos, con
            el desglose de cuánto es producto y cuánto es impuesto.
          </p>
        </section>

        <DealsExplorer daily={daily} dailyError={dailyError} />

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
            incluyen envío. En compras en dólares tu banco puede usar otra tasa de cambio y cobrar comisión. Pilas no
            está afiliado a ninguna de las tiendas.
          </p>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            pilas<span className="text-lime-ink">.</span> — ofertas de verdad, sin letra pequeña.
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
