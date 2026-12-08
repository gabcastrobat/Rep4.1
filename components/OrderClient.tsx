"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useCart } from "./CartContext";

/** Saca del carrito los productos que ya se pagaron en este pedido. */
export function ClearPaidItems({ ids }: { ids: string[] }) {
  const { removeMany } = useCart();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    removeMany(ids);
  }, [ids, removeMany]);
  return null;
}

/** Mientras Wompi confirma el pago, vuelve a consultar cada pocos segundos. */
export function AutoRefresh({ every = 4000, max = 15 }: { every?: number; max?: number }) {
  const router = useRouter();
  const count = useRef(0);
  useEffect(() => {
    const t = setInterval(() => {
      if (++count.current > max) return clearInterval(t);
      router.refresh();
    }, every);
    return () => clearInterval(t);
  }, [router, every, max]);
  return null;
}
