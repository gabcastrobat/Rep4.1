import type { NextRequest } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { DAILY_TAG, getDailyDeals } from "@/lib/deals";
import { pruneRateLimits } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Llamado una vez al día por el Schedule de Vercel (ver vercel.json).
 * Vercel envía `Authorization: Bearer <CRON_SECRET>` cuando la variable existe.
 */
async function handler(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  // Expira la vitrina de ayer y la reconstruye ya mismo, así el primer visitante no espera.
  revalidateTag(DAILY_TAG, { expire: 0 });
  revalidateTag("fx", { expire: 0 });
  // Contadores del límite de peticiones de ayer: ya no sirven.
  const pruned = await pruneRateLimits().catch(() => 0);
  try {
    const result = await getDailyDeals();
    revalidatePath("/");
    return Response.json({
      ok: true,
      deals: result.deals.length,
      sources: result.sources,
      fetchedAt: result.fetchedAt,
      rateLimitsPruned: pruned,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

export { handler as GET, handler as POST };
