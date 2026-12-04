"use client";

import { createContext, useContext } from "react";

/** Ids de tiendas y servicios con programa de afiliados activo (los pasa el layout desde el servidor). */
const AffiliateContext = createContext<readonly string[]>([]);

export function AffiliateProvider({ ids, children }: { ids: string[]; children: React.ReactNode }) {
  return <AffiliateContext.Provider value={ids}>{children}</AffiliateContext.Provider>;
}

export function useAffiliateIds(): readonly string[] {
  return useContext(AffiliateContext);
}

/** Etiqueta bajo un botón de salida que lleva código de afiliado. */
export function AffiliateNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] text-muted ${className}`} title="Si compras por este enlace, pilas. puede recibir una comisión. A ti no te cuesta más.">
      Enlace de afiliado
    </p>
  );
}
