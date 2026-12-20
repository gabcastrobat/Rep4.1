"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "./AccountContext";

/** "Entrar" o el avatar con el menú de la cuenta. No aparece si el login no está configurado. */
export function UserMenu() {
  const { authEnabled, alertsEnabled, status, user } = useAccount();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!authEnabled) return null;
  if (status === "loading") return <div className="skeleton size-10 rounded-full" aria-label="Cargando cuenta" />;
  if (!user) {
    return (
      <Link
        href={`/entrar?${new URLSearchParams({ next: pathname || "/" })}`}
        className="rounded-full border border-line bg-surface px-3 py-2 text-sm font-semibold transition hover:border-ink/40 sm:px-4"
      >
        Entrar
      </Link>
    );
  }
  const initial = (user.name || user.email || "?").trim()[0]?.toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Tu cuenta: ${user.name || user.email}`}
        className="grid size-10 place-items-center overflow-hidden rounded-full border border-line bg-surface font-display font-bold transition hover:border-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.image} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
        ) : (
          initial
        )}
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-12 z-40 w-60 rounded-2xl border border-line bg-surface p-2 shadow-xl">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{user.name || "Tu cuenta"}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <Link role="menuitem" href="/pedidos" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-sm hover:bg-surface-2">
            Mis pedidos
          </Link>
          {alertsEnabled ? (
            <Link role="menuitem" href="/alertas" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-sm hover:bg-surface-2">
              Mis alertas de precio
            </Link>
          ) : null}
          <button
            role="menuitem"
            type="button"
            onClick={() => signOut({ redirectTo: "/" })}
            className="block w-full rounded-xl px-3 py-2 text-left text-sm text-muted hover:bg-surface-2 hover:text-ink"
          >
            Salir
          </button>
        </div>
      ) : null}
    </div>
  );
}
