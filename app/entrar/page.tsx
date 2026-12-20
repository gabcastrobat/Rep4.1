import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { authConfigured, currentUser, safeNext, signIn } from "@/lib/auth";

export const metadata: Metadata = { title: "Entrar · pilas.", robots: { index: false } };

const ERRORS: Record<string, string> = {
  AccessDenied: "Tu correo de Google no está verificado.",
  Configuration: "El login no está bien configurado todavía.",
};

export default async function EntrarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next ?? sp.callbackUrl);
  if (await currentUser()) redirect(next);
  const error = typeof sp.error === "string" ? (ERRORS[sp.error] ?? "No pudimos iniciar sesión. Intenta otra vez.") : null;

  async function google() {
    "use server";
    await signIn("google", { redirectTo: next });
  }

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto grid max-w-md px-4 pb-20 pt-10 sm:pt-16">
        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <p className="font-display text-3xl font-bold tracking-tight">
            Entra y paga <span className="bg-lime px-1 text-[#12150f]">todo junto.</span>
          </p>
          <p className="mt-3 text-sm text-muted">
            Con tu cuenta guardas el carrito en todos tus dispositivos, pagas las ofertas de varias tiendas en un solo pago y
            sigues tus pedidos.
          </p>
          {error ? <p className="mt-4 rounded-xl bg-hot/10 px-3 py-2 text-sm font-semibold text-hot">{error}</p> : null}
          {authConfigured() ? (
            <form action={google} className="mt-6">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-ink px-4 py-3.5 text-sm font-bold text-bg transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                Continuar con Google
              </button>
            </form>
          ) : (
            <p className="mt-6 rounded-xl border border-dashed border-line px-3 py-3 text-sm text-muted">
              El login todavía no está activo en este sitio. Mientras tanto puedes usar el carrito y pagar directo en cada
              tienda.
            </p>
          )}
          <p className="mt-4 text-[11px] text-muted">
            Solo usamos tu nombre y correo de Google para tu cuenta y tus pedidos. Al entrar aceptas los{" "}
            <Link href="/terminos" className="underline hover:text-ink">
              términos
            </Link>{" "}
            y la{" "}
            <Link href="/privacidad" className="underline hover:text-ink">
              política de datos
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
