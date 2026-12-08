import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { CartButton } from "./CartContext";
import { UserMenu } from "./UserMenu";
import { formatCop } from "@/lib/format";
import type { FxQuote } from "@/lib/fx";

export function SiteHeader({ fx, active }: { fx?: FxQuote; active?: "ofertas" | "suscripciones" }) {
  return (
    <header className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
      <Link href="/" className="font-display text-2xl font-bold tracking-tight">
        pilas<span className="text-lime-ink">.</span>
      </Link>
      <div className="flex items-center gap-2 sm:gap-3">
        {fx ? (
          <span
            className="hidden rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted tabular lg:inline"
            title={`Fuente: ${fx.source} · ${fx.date}`}
          >
            Dólar hoy <span className="font-semibold text-ink">{formatCop(fx.usdCop)}</span>
          </span>
        ) : null}
        {active === "suscripciones" ? (
          <Link
            href="/"
            className="rounded-full border border-line bg-surface px-3 py-2 text-sm font-semibold transition hover:border-ink/40 sm:px-4"
          >
            ← Ofertas
          </Link>
        ) : (
          <Link
            href="/suscripciones"
            className="inline-flex items-center gap-2 rounded-full bg-lime px-3 py-2 text-sm font-bold text-[#12150f] transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:px-4"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" />
            </svg>
            Suscripciones
          </Link>
        )}
        <CartButton />
        <UserMenu />
        <ThemeToggle />
      </div>
    </header>
  );
}
