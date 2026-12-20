import type { NextRequest } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { allStoresFailed, runPendingOrders, runPriceAlerts, runPrune, runSourceHealth } from "@/lib/daily-ops";
import { DAILY_TAG, getDailyDeals } from "@/lib/deals";
import { recordPrices } from "@/lib/price-history";
import type { SourceStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Error");

/**
 * Llamado una vez al día por el Schedule de Vercel (ver vercel.json).
 * Vercel envía `Authorization: Bearer <CRON_SECRET>` cuando la variable existe.
 *
 * Hace, en paralelo: la vitrina del día, la revisión de pedidos pendientes en Wompi y la limpieza (límite de
 * peticiones e historial viejo). Con la vitrina lista guarda los precios del día, la salud de cada tienda (y avisa si
 * alguna lleva días fallando) y revisa las alertas de precio. Al final regenera la portada y las páginas de ofertas,
 * que ya leen el historial de hoy.
 */
async function handler(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  // Expira la vitrina de ayer y la reconstruye ya mismo, así el primer visitante no espera.
  revalidateTag(DAILY_TAG, { expire: 0 });
  revalidateTag("fx", { expire: 0 });

  const [deals, pending, pruned] = await Promise.allSettled([getDailyDeals(), runPendingOrders(), runPrune()]);

  let sources: SourceStatus[];
  let prices: number | { error: string } = 0;
  if (deals.status === "fulfilled") {
    sources = deals.value.sources;
    prices = await recordPrices(deals.value.deals).catch((err) => ({ error: errorText(err) }));
  } else {
    sources = allStoresFailed(errorText(deals.reason));
  }
  const health = await runSourceHealth(sources).catch((err) => ({ error: errorText(err) }));
  const alerts = await runPriceAlerts().catch((err) => ({ error: errorText(err) }));
  if (deals.status === "fulfilled") {
    revalidatePath("/");
    revalidatePath("/ofertas", "layout");
  }

  const body = {
    ok: deals.status === "fulfilled",
    deals: deals.status === "fulfilled" ? deals.value.deals.length : 0,
    error: deals.status === "rejected" ? errorText(deals.reason) : undefined,
    fetchedAt: deals.status === "fulfilled" ? deals.value.fetchedAt : undefined,
    sources,
    pendingOrders: pending.status === "fulfilled" ? pending.value : { error: errorText(pending.reason) },
    health,
    pricesSaved: prices,
    priceAlerts: alerts,
    pruned: pruned.status === "fulfilled" ? pruned.value : { error: errorText(pruned.reason) },
  };
  if (pending.status === "rejected") console.error("[cron] pedidos pendientes:", pending.reason);
  return Response.json(body, { status: body.ok ? 200 : 500 });
}

export { handler as GET, handler as POST };
