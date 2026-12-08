"use client";

import { matchesGender, type Gender } from "@/lib/gender";
import type { Category, Deal } from "@/lib/types";

export interface CategoryPick {
  category: Category;
  gender?: Gender;
}

interface Stats {
  count: number;
  /** Mayor descuento creíble (sin contar los sospechosos). */
  maxPct: number;
  images: string[];
}

/** Cuántas ofertas hay, el mayor descuento y unas fotos para la tarjeta. Las ofertas ya vienen rankeadas. */
export function statsFor(deals: Deal[], images = 3): Stats {
  let maxPct = 0;
  const imgs: string[] = [];
  for (const d of deals) {
    if (!d.suspicious && d.discountPct > maxPct) maxPct = d.discountPct;
    if (d.image && imgs.length < images && !imgs.includes(d.image)) imgs.push(d.image);
  }
  return { count: deals.length, maxPct, images: imgs };
}

type Tone = "lime" | "ink" | "hot" | "surface" | "night";

const TONES: Record<Tone, { card: string; pill: string; cta: string }> = {
  lime: { card: "bg-lime text-[#12150f]", pill: "bg-[#12150f] text-lime", cta: "bg-[#12150f] text-lime" },
  ink: { card: "bg-ink text-bg", pill: "bg-lime text-[#12150f]", cta: "bg-bg text-ink" },
  hot: { card: "bg-hot text-white", pill: "bg-white text-[#12150f]", cta: "bg-white text-[#12150f]" },
  surface: { card: "border border-line bg-surface text-ink", pill: "bg-hot text-white", cta: "bg-ink text-bg" },
  night: { card: "bg-[#12150f] text-[#f1f4ec] ring-1 ring-line", pill: "bg-lime text-[#12150f]", cta: "bg-lime text-[#12150f]" },
};

interface Tile {
  key: string;
  pick: CategoryPick;
  eyebrow: string;
  title: string;
  blurb?: string;
  tone: Tone;
  big?: boolean;
}

const TILES: Tile[] = [
  {
    key: "mujer",
    pick: { category: "ropa", gender: "mujer" },
    eyebrow: "Moda · Temporada de rebajas",
    title: "Mujer",
    blurb: "Vestidos, jeans, blusas, vestidos de baño y calzado de Studio F, Ela, Naf Naf, Agua Bendita y más.",
    tone: "lime",
    big: true,
  },
  { key: "hombre", pick: { category: "ropa", gender: "hombre" }, eyebrow: "Moda", title: "Hombre", tone: "ink" },
  { key: "libros", pick: { category: "libros" }, eyebrow: "Sin IVA", title: "Libros", tone: "hot" },
  { key: "tecnologia", pick: { category: "tecnologia" }, eyebrow: "Gadgets", title: "Tecnología", tone: "surface" },
  { key: "juegos", pick: { category: "juegos" }, eyebrow: "Digital", title: "Juegos", tone: "night" },
];

function dealsFor(deals: Deal[], pick: CategoryPick): Deal[] {
  return deals.filter((d) => d.category === pick.category && (!pick.gender || matchesGender(d.gender, pick.gender)));
}

const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** Vitrina tipo bento: una tarjeta promocional por sección, con el mayor descuento del día. */
export function CategoryShowcase({
  deals,
  active,
  onPick,
}: {
  deals: Deal[];
  active: CategoryPick | null;
  onPick: (pick: CategoryPick) => void;
}) {
  return (
    <section aria-labelledby="showcase-title" className="mt-12">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Compra por sección</p>
          <h2 id="showcase-title" className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            ¿Para dónde vamos hoy?
          </h2>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:grid-rows-2">
        {TILES.map((t) => {
          const s = statsFor(dealsFor(deals, t.pick), t.big ? 3 : 2);
          const tone = TONES[t.tone];
          const isActive = active?.category === t.pick.category && (active.gender ?? null) === (t.pick.gender ?? null);
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onPick(t.pick)}
              aria-pressed={isActive}
              className={`group relative isolate flex flex-col overflow-hidden rounded-3xl text-left transition hover:-translate-y-0.5 hover:shadow-[0_18px_50px_-25px_rgba(0,0,0,0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
                tone.card
              } ${t.big ? "col-span-2 min-h-[380px] p-6 sm:min-h-[340px] sm:p-8 lg:row-span-2" : "min-h-[190px] p-4 sm:p-5"} ${
                isActive ? "ring-2 ring-ink ring-offset-2 ring-offset-bg" : ""
              }`}
            >
              {/* Brillo de fondo */}
              <span
                aria-hidden
                className="pointer-events-none absolute -right-16 -top-16 -z-10 size-64 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.35),transparent_65%)]"
              />

              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] opacity-75">{t.eyebrow}</span>
              <span
                className={`mt-1 font-display font-bold leading-none tracking-tight ${
                  t.big ? "text-5xl sm:text-7xl" : "text-2xl sm:text-3xl"
                }`}
              >
                {t.title}
              </span>

              {s.maxPct > 0 ? (
                <span
                  className={`mt-3 inline-flex w-fit items-center rounded-full px-2.5 py-1 font-display font-bold tabular ${tone.pill} ${
                    t.big ? "text-base sm:text-lg" : "text-xs sm:text-sm"
                  }`}
                >
                  {s.maxPct >= 100 ? "¡Hay gratis!" : `Hasta −${s.maxPct}%`}
                </span>
              ) : null}

              {t.big && t.blurb ? (
                <span className="relative z-10 mt-4 max-w-[16rem] text-sm leading-relaxed opacity-80 sm:max-w-[17rem] sm:text-base">{t.blurb}</span>
              ) : null}

              <span className="mt-auto flex items-end justify-between gap-2 pt-4">
                <span className="flex flex-col gap-2">
                  <span className="text-xs opacity-75 tabular">{s.count ? `${s.count} ofertas hoy` : "Busca en vivo"}</span>
                  <span
                    className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition group-hover:gap-2.5 ${tone.cta}`}
                  >
                    Ver {t.big ? "colección" : "ofertas"} <Arrow />
                  </span>
                </span>
              </span>

              {/* Fotos de productos tipo sticker */}
              {s.images.length ? (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute ${
                    t.big ? "bottom-6 right-5 flex sm:bottom-8 sm:right-8" : "bottom-4 right-3 hidden sm:right-4 sm:flex"
                  }`}
                >
                  {s.images.map((src, i) => (
                    <span
                      key={src}
                      className={`grid place-items-center overflow-hidden rounded-2xl bg-white shadow-[0_10px_30px_-12px_rgba(0,0,0,0.5)] ring-1 ring-black/5 transition duration-300 group-hover:rotate-0 motion-reduce:transition-none ${
                        t.big ? "size-24 p-2 sm:size-36 sm:p-3" : "size-14 p-1.5 sm:size-16"
                      } ${i > 0 ? (t.big ? "-ml-8 sm:-ml-12" : "-ml-6") : ""} ${
                        ["-rotate-6", "rotate-3 translate-y-2", "rotate-[8deg] -translate-y-1"][i]
                      } ${t.big && i === 2 ? "hidden sm:grid" : ""}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-contain" />
                    </span>
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}

const GENDER_CARDS: { id: "mujer" | "hombre"; label: string; on: string; pill: string }[] = [
  { id: "mujer", label: "Mujer", on: "border-transparent bg-lime text-[#12150f]", pill: "bg-[#12150f] text-lime" },
  { id: "hombre", label: "Hombre", on: "border-transparent bg-ink text-bg", pill: "bg-lime text-[#12150f]" },
];

/** Ropa dividida por género: dos tarjetas grandes (Mujer / Hombre) y accesos a todo y a niños. */
export function GenderSplit({
  deals,
  gender,
  onChange,
}: {
  deals: Deal[];
  gender: Gender | "todos";
  onChange: (g: Gender | "todos") => void;
}) {
  const kids = deals.filter((d) => matchesGender(d.gender, "ninos")).length;
  return (
    <div className="mt-4">
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Ropa para">
        {GENDER_CARDS.map((g) => {
          const active = gender === g.id;
          const s = statsFor(
            deals.filter((d) => matchesGender(d.gender, g.id)),
            3,
          );
          return (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(active ? "todos" : g.id)}
              className={`group relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border p-4 text-left transition sm:rounded-3xl sm:p-5 ${
                active ? g.on : "border-line bg-surface text-ink hover:border-ink/40"
              }`}
            >
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] opacity-70">Ropa</span>
                <span className="block font-display text-2xl font-bold leading-tight tracking-tight sm:text-4xl">{g.label}</span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  {s.maxPct > 0 ? (
                    <span className={`rounded-full px-2 py-0.5 font-display font-bold tabular ${active ? g.pill : "bg-hot text-white"}`}>
                      −{s.maxPct}%
                    </span>
                  ) : null}
                  <span className="opacity-70 tabular">{s.count} ofertas</span>
                </span>
              </span>
              {s.images.length ? (
                <span aria-hidden className="hidden shrink-0 sm:flex">
                  {s.images.map((src, i) => (
                    <span
                      key={src}
                      className={`grid size-12 place-items-center overflow-hidden rounded-full bg-white p-1 ring-2 sm:size-16 ${
                        active ? "ring-black/10" : "ring-surface"
                      } ${i > 0 ? "-ml-4 sm:-ml-5" : ""} ${i === 2 ? "hidden md:grid" : ""}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-contain" />
                    </span>
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <button
          type="button"
          onClick={() => onChange("todos")}
          className={`rounded-full px-3 py-1.5 font-semibold transition ${
            gender === "todos" ? "bg-ink text-bg" : "border border-line text-muted hover:text-ink"
          }`}
        >
          Toda la ropa <span className="tabular opacity-70">{deals.length}</span>
        </button>
        <button
          type="button"
          onClick={() => onChange(gender === "ninos" ? "todos" : "ninos")}
          className={`rounded-full px-3 py-1.5 font-semibold transition ${
            gender === "ninos" ? "bg-ink text-bg" : "border border-line text-muted hover:text-ink"
          }`}
        >
          Niños <span className="tabular opacity-70">{kids}</span>
        </button>
      </div>
    </div>
  );
}

/** Franja de la sección de libros: el gancho es que no pagan IVA. */
export function BooksBanner({ storeNames }: { storeNames: string[] }) {
  return (
    <div className="relative mt-4 flex items-center justify-between gap-4 overflow-hidden rounded-3xl bg-[#12150f] p-5 text-[#f1f4ec] ring-1 ring-line sm:p-7">
      <div className="relative z-10 max-w-xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lime">Dato que ahorra</p>
        <p className="mt-1 font-display text-xl font-bold leading-snug tracking-tight sm:text-3xl">
          Los libros no pagan IVA. <span className="text-lime">El precio que ves es el final.</span>
        </p>
        <p className="mt-2 text-sm opacity-70">
          Novela, infantil, historia, autoayuda y más de {new Intl.ListFormat("es", { type: "conjunction" }).format(storeNames)}, ordenados por mayor descuento.
        </p>
      </div>
      <p aria-hidden className="relative z-10 hidden shrink-0 text-right font-display leading-none sm:block">
        <span className="block text-xs font-semibold uppercase tracking-[0.2em] opacity-60">IVA</span>
        <span className="block text-7xl font-bold text-lime">0%</span>
      </p>
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -right-10 size-72 rounded-full bg-[radial-gradient(circle,rgba(200,241,53,0.22),transparent_65%)]"
      />
    </div>
  );
}
