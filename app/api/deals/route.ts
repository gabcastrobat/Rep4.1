import { getDailyDeals } from "@/lib/deals";
import { withInsights } from "@/lib/price-history";

export const revalidate = 3600;

/** Vitrina diaria en JSON (la misma que pinta la página principal). */
export async function GET() {
  try {
    return Response.json(await withInsights(await getDailyDeals()));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return Response.json({ error: message }, { status: 502 });
  }
}
