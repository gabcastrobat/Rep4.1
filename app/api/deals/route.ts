import { getDailyDeals } from "@/lib/deals";

export const revalidate = 3600;

/** Vitrina diaria en JSON (la misma que pinta la página principal). */
export async function GET() {
  try {
    return Response.json(await getDailyDeals());
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return Response.json({ error: message }, { status: 502 });
  }
}
