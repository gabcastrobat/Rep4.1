"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { parsePrice, suggestedTarget } from "@/lib/alert-rules";
import { formatCop } from "@/lib/format";
import type { Deal } from "@/lib/types";
import { useAccount } from "./AccountContext";

const STEPS = [0.05, 0.1, 0.2];

type State = { kind: "idle" } | { kind: "saving" } | { kind: "done"; email: string } | { kind: "error"; message: string };

const digits = (n: number) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(n);

/**
 * Campana en la esquina de la foto: "avísame cuando baje de X". Sin sesión lleva a /entrar y vuelve a la misma
 * página. El panel se abre desde arriba de la foto y tapa parte de la tarjeta.
 */
export function PriceAlertButton({ deal }: { deal: Deal }) {
  const { alertsEnabled, status, user } = useAccount();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(() => digits(suggestedTarget(deal.price.total)));
  const [state, setState] = useState<State>({ kind: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!alertsEnabled || deal.price.total <= 0) return null;
  const saved = state.kind === "done";

  function onClick() {
    if (status === "loading") return;
    if (!user) {
      window.location.assign(`/entrar?${new URLSearchParams({ next: window.location.pathname + window.location.search })}`);
      return;
    }
    setOpen((o) => !o);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = parsePrice(target);
    if (!(value > 0)) return setState({ kind: "error", message: "Escribe un precio en pesos, por ejemplo 1.500.000." });
    if (value >= deal.price.total) return setState({ kind: "error", message: `Tiene que ser menos de ${formatCop(deal.price.total)}.` });
    setState({ kind: "saving" });
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: deal.id,
          storeId: deal.storeId,
          category: deal.category,
          title: deal.title,
          url: deal.url,
          image: deal.image,
          price: deal.price.total,
          target: value,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; email?: string };
      if (res.status === 401) {
        window.location.assign(`/entrar?${new URLSearchParams({ next: window.location.pathname + window.location.search })}`);
        return;
      }
      if (!res.ok) return setState({ kind: "error", message: data.error ?? "No se pudo crear la alerta." });
      setState({ kind: "done", email: data.email ?? user?.email ?? "" });
    } catch {
      setState({ kind: "error", message: "Sin conexión. Intenta otra vez." });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        aria-expanded={open}
        aria-label={saved ? `Alerta de precio creada para ${deal.title}` : `Avísame si baja el precio de ${deal.title}`}
        title={saved ? "Alerta creada" : "Avísame si baja"}
        className={`absolute bottom-2 right-2 grid size-9 place-items-center rounded-full shadow-sm ring-1 ring-black/10 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime sm:bottom-3 sm:right-3 ${
          saved ? "bg-lime text-[#12150f]" : "bg-white/90 text-[#12150f] hover:bg-white"
        }`}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-labelledby={titleId}
          className="absolute inset-x-2 top-2 z-20 rounded-2xl border border-line bg-surface p-3 text-ink shadow-[0_16px_40px_-16px_rgba(0,0,0,0.5)] sm:inset-x-3 sm:top-3"
        >
          <div className="flex items-start justify-between gap-2">
            <p id={titleId} className="text-sm font-semibold">
              Avísame si baja
            </p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar" className="-m-1 rounded-lg p-1 text-muted hover:text-ink">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {saved ? (
            <div className="mt-2 space-y-2 text-xs">
              <p>
                Listo. Te escribimos{state.email ? ` a ${state.email}` : ""} cuando cueste {formatCop(parsePrice(target))} o menos. Revisamos
                los precios cada mañana.
              </p>
              <Link href="/alertas" className="inline-block font-semibold underline">
                Ver mis alertas
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-2 space-y-2">
              <p className="text-xs text-muted tabular">Hoy cuesta {formatCop(deal.price.total)}.</p>
              <label className="block text-xs font-medium">
                Cuando cueste esto o menos
                <span className="mt-1 flex items-center rounded-xl border border-line bg-surface-2 px-3 focus-within:border-ink/50">
                  <span className="text-muted">$</span>
                  <input
                    ref={inputRef}
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      if (state.kind === "error") setState({ kind: "idle" });
                    }}
                    inputMode="numeric"
                    autoComplete="off"
                    className="w-full min-w-0 bg-transparent px-1.5 py-2 text-sm tabular outline-none"
                  />
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {STEPS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setTarget(digits(suggestedTarget(deal.price.total, pct)))}
                    className="whitespace-nowrap rounded-full border border-line px-2 py-0.5 text-[11px] font-medium tabular hover:border-ink/40"
                  >
                    −{Math.round(pct * 100)}%
                  </button>
                ))}
              </div>
              {state.kind === "error" ? (
                <p role="alert" className="text-xs text-hot">
                  {state.message}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={state.kind === "saving"}
                className="w-full rounded-xl bg-ink px-3 py-2 text-sm font-semibold text-bg transition hover:opacity-90 disabled:opacity-60"
              >
                {state.kind === "saving" ? "Guardando…" : "Crear alerta"}
              </button>
            </form>
          )}
        </div>
      ) : null}
    </>
  );
}
