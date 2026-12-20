import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CheckoutForm } from "@/components/CheckoutForm";
import { SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Pagar · pilas.", robots: { index: false } };

export default async function CheckoutPage() {
  await connection();
  const config = siteConfig();
  if (!config.payEnabled) {
    return (
      <div className="relative z-10">
        <SiteHeader />
        <main className="mx-auto max-w-xl px-4 pb-20 pt-10">
          <h1 className="font-display text-3xl font-bold tracking-tight">Pagos en pilas. muy pronto</h1>
          <p className="mt-3 text-muted">Por ahora paga cada tienda directo desde el carrito.</p>
          <Link href="/" className="mt-6 inline-block rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-[#12150f]">
            Ver ofertas
          </Link>
        </main>
      </div>
    );
  }
  const user = await currentUser();
  if (!user) redirect("/entrar?next=/checkout");

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight sm:text-5xl">
          Un solo pago,{" "}
          <span className="relative whitespace-nowrap">
            <span className="relative z-10">varias tiendas.</span>
            <span className="absolute inset-x-0 bottom-1 -z-0 h-3 bg-lime/80" aria-hidden />
          </span>
        </h1>
        <p className="mt-3 max-w-2xl text-muted">
          Confirmamos el precio en vivo con cada tienda, pagas con Wompi y nosotros hacemos los pedidos a tu nombre.
        </p>
        <CheckoutForm userName={user.name} commissionRate={config.commissionRate} testMode={config.testMode} />
      </main>
    </div>
  );
}
