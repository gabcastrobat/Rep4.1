import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { CATEGORY_PAGES, capitalize, topicsFor } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Ofertas por categoría: tecnología, ropa, libros y juegos · pilas.",
  description: "Todas las páginas de ofertas de pilas.: tecnología, ropa, libros y videojuegos en tiendas colombianas, con el IVA incluido.",
  alternates: { canonical: "/ofertas" },
};

/** Índice de las páginas de ofertas (también sirve para que los buscadores las encuentren todas). */
export default function OfertasIndex() {
  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight">Ofertas por categoría</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Lo más rebajado de hoy en cada categoría y búsquedas listas para lo que más se compra. Todos los precios en pesos, con el IVA
          incluido.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {CATEGORY_PAGES.map((c) => (
            <section key={c.slug} className="rounded-3xl border border-line bg-surface p-5">
              <h2 className="font-display text-xl font-bold">
                <Link href={`/ofertas/${c.slug}`} className="hover:underline">
                  {c.h1}
                </Link>
              </h2>
              <p className="mt-1 text-sm text-muted">{c.description}</p>
              {topicsFor(c.category).length ? (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {topicsFor(c.category).map((t) => (
                    <li key={t.slug}>
                      <Link href={`/ofertas/${c.slug}/${t.slug}`} className="block rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium hover:text-lime-ink">
                        {capitalize(t.name)}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
