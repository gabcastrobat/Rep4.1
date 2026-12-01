import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SubscriptionsExplorer } from "@/components/SubscriptionsExplorer";
import { SUBSCRIPTIONS, todayInBogota } from "@/lib/subscriptions";

export const metadata: Metadata = {
  title: "Suscripciones · pilas.",
  description:
    "Precios de streaming, música, juegos y productividad en Colombia, con IVA incluido, planes familiares por persona y ofertas vigentes.",
};

// Se regenera a diario para que las ofertas vencidas desaparezcan solas.
export const revalidate = 86400;

export default function SuscripcionesPage() {
  const today = todayInBogota();
  const planCount = SUBSCRIPTIONS.reduce((n, s) => n + s.plans.length, 0);

  return (
    <div className="relative z-10">
      <SiteHeader active="suscripciones" />
      <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <section className="max-w-3xl pb-10 pt-6 sm:pt-10">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
            {SUBSCRIPTIONS.length} servicios · {planCount} planes
          </p>
          <h1 className="mt-5 font-display text-4xl font-bold leading-[1.05] tracking-tight text-balance sm:text-6xl">
            Suscripciones:{" "}
            <span className="relative whitespace-nowrap">
              <span className="relative z-10">lo que pagas al mes.</span>
              <span className="absolute inset-x-0 bottom-1 -z-0 h-3 bg-lime/80 sm:bottom-2 sm:h-4" aria-hidden />
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted text-pretty sm:text-lg">
            Streaming, música, juegos y productividad en Colombia, con IVA incluido. Mira cuánto sale cada plan, cuánto
            le toca a cada persona en los planes familiares y qué está en oferta hoy.
          </p>
        </section>

        <SubscriptionsExplorer today={today} />

        <section className="mt-16 rounded-3xl border border-line bg-surface p-6 text-sm text-muted sm:p-8">
          <h2 className="font-display text-lg font-bold text-ink">Antes de suscribirte</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li>Los precios son mensuales, en pesos y con el IVA del 19 % incluido, como los publica cada servicio.</li>
            <li>
              Los marcados como “precio de referencia” no se pudieron leer en la página oficial; confírmalos en la tienda.
            </li>
            <li>
              Los planes familiares tienen reglas: Spotify, Netflix y YouTube piden que las personas vivan en el mismo
              hogar; Apple y Microsoft usan su grupo familiar.
            </li>
            <li>
              Lank es una plataforma para dividir suscripciones con otras personas. Opera en Chile, México y Perú, y no
              está confirmado que funcione en Colombia. Pilas solo enlaza a su sitio.
            </li>
            <li>Pilas no vende suscripciones ni está afiliado a estos servicios: “Suscribirme” te lleva a la página oficial.</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
