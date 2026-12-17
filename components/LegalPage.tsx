import Link from "next/link";
import { SiteHeader } from "./SiteHeader";
import { LEGAL_VERSION } from "@/lib/legal";

/** Marco común de /terminos y /privacidad. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pb-20 sm:px-6">
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted">Última actualización: {LEGAL_VERSION}</p>
        <div className="mt-8 space-y-4 text-[15px] leading-relaxed [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          {children}
        </div>
        <p className="mt-12 text-sm text-muted">
          <Link href="/terminos" className="underline hover:text-ink">
            Términos y condiciones
          </Link>{" "}
          ·{" "}
          <Link href="/privacidad" className="underline hover:text-ink">
            Política de tratamiento de datos
          </Link>
        </p>
      </main>
    </div>
  );
}
