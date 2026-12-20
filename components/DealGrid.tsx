"use client";

import { STORES } from "@/lib/stores";
import type { Deal } from "@/lib/types";
import { DealCard } from "./DealCard";

const storeColor = (id: string) => STORES.find((s) => s.id === id)?.color ?? "#444";

/** Cuadrícula de ofertas para páginas que se arman en el servidor (las de /ofertas). */
export function DealGrid({ deals }: { deals: Deal[] }) {
  return (
    <div className="grid grid-cols-2 items-start gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {deals.map((d) => (
        <DealCard key={d.id} deal={d} storeColor={storeColor(d.storeId)} />
      ))}
    </div>
  );
}
