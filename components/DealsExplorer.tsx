"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DealCard, DealCardSkeleton } from "./DealCard";
import { BooksBanner, CategoryShowcase, GenderSplit, type CategoryPick } from "./CategoryShowcase";
import { matchesGender, type Gender } from "@/lib/gender";
import { outboundHref, outboundRel } from "@/lib/outbound";
import { useAffiliateIds } from "./AffiliateContext";
import { STORES } from "@/lib/stores";
import { formatDateTime, timeAgo } from "@/lib/format";
import type { Category, Deal, SearchResult } from "@/lib/types";

type Cat = Category | "todo";
type Sort = "relevancia" | "descuento" | "precio-asc" | "precio-desc" | "ahorro";

const TABS: { id: Cat; label: string; emoji: string }[] = [
  { id: "todo", label: "Todo", emoji: "✦" },
  { id: "tecnologia", label: "Tecnología", emoji: "⌁" },
  { id: "ropa", label: "Ropa", emoji: "✂" },
  { id: "libros", label: "Libros", emoji: "❦" },
  { id: "juegos", label: "Juegos", emoji: "▶" },
];

const CATEGORY_PARAMS = new Set(["tecnologia", "ropa", "libros", "juegos"]);

const SUGGESTIONS: Record<Cat, string[]> = {
  todo: ["Portátil", "iPhone", "Audífonos", "Smart TV", "Jean", "Chaqueta", "Novela", "GTA"],
  tecnologia: ["Portátil", "iPhone", "Samsung Galaxy", "Audífonos", "Smart TV", "Tablet", "PlayStation", "Smartwatch"],
  ropa: ["Jean", "Chaqueta", "Camisa", "Vestido", "Tenis", "Buzo", "Blusa", "Pantalón"],
  libros: ["García Márquez", "Novela", "Harry Potter", "Infantil", "Manga", "Historia de Colombia", "Autoayuda", "Cocina"],
  juegos: ["EA Sports FC", "Call of Duty", "Grand Theft Auto", "Resident Evil", "Spider-Man", "Elden Ring", "Minecraft", "Hollow Knight"],
};

const SORTS: { id: Sort; label: string }[] = [
  { id: "relevancia", label: "Recomendado" },
  { id: "descuento", label: "Mayor descuento" },
  { id: "ahorro", label: "Mayor ahorro en $" },
  { id: "precio-asc", label: "Precio: menor a mayor" },
  { id: "precio-desc", label: "Precio: mayor a menor" },
];

const GENDER_TITLES: Record<Gender | "todos", string> = {
  todos: "Ropa con descuento, de todas las marcas",
  mujer: "Moda mujer: lo más rebajado de hoy",
  hombre: "Moda hombre: lo más rebajado de hoy",
  ninos: "Ropa para niños con descuento",
  unisex: "Ropa unisex con descuento",
};

function dailyTitle(category: Cat, gender: Gender | "todos"): string {
  if (category === "ropa") return GENDER_TITLES[gender];
  if (category === "libros") return "Libros en oferta, sin IVA";
  if (category === "tecnologia") return "Tecnología con los mayores descuentos";
  if (category === "juegos") return "Juegos en oferta (y gratis) hoy";
  return "Las ofertas más fuertes de hoy";
}

const GENDER_PARAMS = new Set(["mujer", "hombre", "ninos"]);

const PAGE = 24;
const storeColor = (id: string) => STORES.find((s) => s.id === id)?.color ?? "#444";

function sortDeals(deals: Deal[], sort: Sort): Deal[] {
  const d = [...deals];
  switch (sort) {
    case "descuento":
      return d.sort((a, b) => b.discountPct - a.discountPct);
    case "ahorro":
      return d.sort((a, b) => b.savings - a.savings);
    case "precio-asc":
      return d.sort((a, b) => a.price.total - b.price.total);
    case "precio-desc":
      return d.sort((a, b) => b.price.total - a.price.total);
    default:
      return d;
  }
}

export function DealsExplorer({ daily: initialDaily, dailyError: initialDailyError }: { daily: SearchResult | null; dailyError?: string }) {
  const affiliateIds = useAffiliateIds();
  const [daily, setDaily] = useState<SearchResult | null>(initialDaily);
  const [dailyError, setDailyError] = useState<string | undefined>(initialDailyError);
  const [category, setCategory] = useState<Cat>("todo");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [live, setLive] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stores, setStores] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<Sort>("relevancia");
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [gender, setGender] = useState<Gender | "todos">("todos");
  const [visible, setVisible] = useState(PAGE);
  const [now, setNow] = useState<number | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Estado inicial desde la URL (?q=…&cat=…) para poder compartir búsquedas.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q") ?? "";
    const cat = params.get("cat");
    if (cat && CATEGORY_PARAMS.has(cat)) setCategory(cat as Category);
    const g = params.get("g");
    if (cat === "ropa" && g && GENDER_PARAMS.has(g)) setGender(g as Gender);
    if (q) {
      setInput(q);
      setQuery(q);
    }
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Si la página se generó sin vitrina (p. ej. una tienda caída en el build), se pide en el cliente.
  useEffect(() => {
    if (initialDaily) return;
    fetch("/api/deals")
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Error");
        setDaily(data as SearchResult);
        setDailyError(undefined);
      })
      .catch((e: unknown) => setDailyError((e as Error).message));
  }, [initialDaily]);

  // Mantiene la URL al día sin recargar.
  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category !== "todo") params.set("cat", category);
    if (category === "ropa" && gender !== "todos") params.set("g", gender);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [query, category, gender]);

  // Búsqueda en vivo.
  useEffect(() => {
    if (!query) {
      setLive(null);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    fetch(`/api/search?q=${encodeURIComponent(query)}&cat=${category}`, { signal: ctrl.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "No pudimos consultar las tiendas");
        setLive(data as SearchResult);
      })
      .catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [query, category]);

  useEffect(() => setVisible(PAGE), [query, category, stores, sort, onlyDiscount, gender]);

  const runSearch = useCallback((q: string) => {
    const clean = q.trim();
    setInput(clean);
    setQuery(clean.length >= 2 ? clean : "");
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  const source = query ? live : daily;
  const availableStores = STORES.filter((s) => category === "todo" || s.categories.includes(category));

  const deals = useMemo(() => {
    let list = source?.deals ?? [];
    if (category !== "todo") list = list.filter((d) => d.category === category);
    if (category === "ropa") list = list.filter((d) => matchesGender(d.gender, gender));
    if (stores.size) list = list.filter((d) => stores.has(d.storeId));
    if (onlyDiscount) list = list.filter((d) => d.discountPct > 0);
    return sortDeals(list, sort);
  }, [source, category, stores, onlyDiscount, sort, gender]);

  const ropaDeals = useMemo(() => (source?.deals ?? []).filter((d) => d.category === "ropa"), [source]);

  const counts = useMemo(() => {
    const all = source?.deals ?? [];
    return {
      todo: all.length,
      tecnologia: all.filter((d) => d.category === "tecnologia").length,
      ropa: all.filter((d) => d.category === "ropa").length,
      libros: all.filter((d) => d.category === "libros").length,
      juegos: all.filter((d) => d.category === "juegos").length,
    };
  }, [source]);

  const okSources = source?.sources.filter((s) => s.ok) ?? [];
  const failedSources = source?.sources.filter((s) => !s.ok) ?? [];
  const bestSaving = deals.reduce<Deal | null>((best, d) => (!best || d.savings > best.savings ? d : best), null);

  function pickSection({ category: c, gender: g }: CategoryPick) {
    setCategory(c);
    setStores(new Set());
    setGender(g ?? "todos");
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function toggleStore(id: string) {
    setStores((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      {/* Buscador */}
      <section className="relative mx-auto max-w-3xl">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(input);
          }}
          className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.5)] focus-within:border-ink/40"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="ml-2 shrink-0 text-muted" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <label htmlFor="q" className="sr-only">
            Buscar producto
          </label>
          <input
            id="q"
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="¿Qué estás buscando? Ej: portátil Lenovo, jean mujer…"
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted"
          />
          {query ? (
            <button
              type="button"
              onClick={() => runSearch("")}
              className="rounded-xl px-3 py-2 text-sm text-muted hover:text-ink"
            >
              Limpiar
            </button>
          ) : null}
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-[#12150f] transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:px-5"
          >
            Buscar
          </button>
        </form>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS[category].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => runSearch(s)}
              className="rounded-full border border-line bg-surface/60 px-3 py-1 text-xs text-muted transition hover:border-ink/40 hover:text-ink"
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      {/* Vitrina por secciones */}
      {!query && daily ? (
        <CategoryShowcase
          deals={daily.deals}
          active={category === "todo" ? null : { category, gender: category === "ropa" && gender !== "todos" ? gender : undefined }}
          onPick={pickSection}
        />
      ) : null}

      {/* Resultados */}
      <section ref={resultsRef} className="mt-12 scroll-mt-6" aria-live="polite">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
              {query ? "Búsqueda en vivo" : "Vitrina del día"}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {query ? (
                <>
                  Resultados para <span className="bg-lime px-1.5 text-[#12150f]">“{query}”</span>
                </>
              ) : (
                dailyTitle(category, gender)
              )}
            </h2>
            {source ? (
              <p className="mt-2 text-sm text-muted">
                {okSources.length} de {source.sources.length} tiendas respondieron ·{" "}
                {query
                  ? now
                    ? `consultado ${timeAgo(source.fetchedAt, now)}`
                    : "consultado hace un momento"
                  : `actualizado el ${formatDateTime(source.fetchedAt)}`}
                {failedSources.length ? (
                  <span title={failedSources.map((s) => `${s.storeName}: ${s.error ?? "sin respuesta"}`).join("\n")}>
                    {" "}
                    · sin respuesta: {failedSources.map((s) => s.storeName).join(", ")}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyDiscount}
                onChange={(e) => setOnlyDiscount(e.target.checked)}
                className="size-4 accent-[var(--lime-ink)]"
              />
              Solo con descuento
            </label>
            <label className="sr-only" htmlFor="sort">
              Ordenar por
            </label>
            <select
              id="sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="rounded-xl border border-line bg-surface px-3 py-2 text-sm"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Categorías */}
        <div
          className="no-scrollbar -mx-4 mt-6 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:px-0"
          role="tablist"
          aria-label="Categoría"
        >
          {TABS.map((t) => {
            const active = category === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategory(t.id);
                  setStores(new Set());
                  setGender("todos");
                }}
                className={`flex shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition sm:gap-2 sm:px-4 sm:text-sm ${
                  active ? "bg-ink text-bg" : "border border-line bg-surface text-ink hover:border-ink/40"
                }`}
              >
                <span aria-hidden className="hidden sm:inline">
                  {t.emoji}
                </span>
                {t.label}
                {source ? (
                  <span className={`tabular hidden text-xs sm:inline ${active ? "opacity-70" : "text-muted"}`}>{counts[t.id]}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Ropa por género: Mujer / Hombre */}
        {category === "ropa" ? <GenderSplit deals={ropaDeals} gender={gender} onChange={setGender} /> : null}

        {/* Libros: el gancho del IVA */}
        {category === "libros" ? <BooksBanner storeNames={availableStores.map((s) => s.name)} /> : null}

        {/* Tiendas */}
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Filtrar por tienda">
          {availableStores.map((s) => {
            const active = stores.has(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleStore(s.id)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                  active ? "border-ink bg-ink text-bg" : "border-line text-muted hover:text-ink"
                }`}
              >
                <span className="size-2 rounded-full ring-1 ring-ink/20" style={{ background: s.color }} aria-hidden />
                {s.name}
              </button>
            );
          })}
          {stores.size ? (
            <button type="button" onClick={() => setStores(new Set())} className="px-2 text-xs underline text-muted">
              Todas
            </button>
          ) : null}
        </div>

        {query && (category === "juegos" || category === "todo") && !loading ? (
          <p className="mt-4 text-xs text-muted">
            En PlayStation Store y Epic Games buscamos dentro de sus ofertas vigentes; en Steam, en todo el catálogo.
          </p>
        ) : null}

        {bestSaving && bestSaving.savings > 0 && !loading ? (
          <p className="mt-6 rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
            <span className="font-semibold">Pilas con esta:</span> el mayor ahorro en pantalla es{" "}
            <a href={outboundHref(bestSaving.url, "destacado")} target="_blank" rel={outboundRel(bestSaving.url, affiliateIds)} className="font-semibold underline decoration-lime decoration-2 underline-offset-4">
              {bestSaving.title}
            </a>{" "}
            en {bestSaving.storeName}.
          </p>
        ) : null}

        <div className="mt-6 grid grid-cols-2 items-start gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {loading
            ? Array.from({ length: 10 }, (_, i) => <DealCardSkeleton key={i} />)
            : deals.slice(0, visible).map((d) => <DealCard key={d.id} deal={d} storeColor={storeColor(d.storeId)} />)}
        </div>

        {!loading && (error || (!query && dailyError && !daily)) ? (
          <EmptyState
            title="Las tiendas no respondieron"
            text={`${error ?? dailyError}. Intenta de nuevo en un momento.`}
          />
        ) : null}
        {!loading && !error && source && deals.length === 0 ? (
          <EmptyState
            title="Nada por aquí"
            text="Prueba otra palabra, quita filtros de tienda o cambia de categoría."
          />
        ) : null}

        {!loading && deals.length > visible ? (
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => setVisible((v) => v + PAGE)}
              className="rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-semibold hover:border-ink/40"
            >
              Ver más ofertas ({deals.length - visible})
            </button>
          </div>
        ) : null}
      </section>
    </>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto mt-6 max-w-md rounded-2xl border border-dashed border-line p-8 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </div>
  );
}
