import { after, type NextRequest } from "next/server";
import { searchDeals } from "@/lib/deals";
import { recordPrices, withInsights } from "@/lib/price-history";
import { clientIp, rateLimit, RULES, tooManyRequests } from "@/lib/rate-limit";
import type { Category } from "@/lib/types";

export const maxDuration = 30;

const CATEGORIES = new Set(["todo", "tecnologia", "ropa", "libros", "juegos"]);

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const catParam = request.nextUrl.searchParams.get("cat") ?? "todo";
  const category = (CATEGORIES.has(catParam) ? catParam : "todo") as Category | "todo";

  if (q.length < 2) {
    return Response.json({ error: "Escribe al menos 2 letras." }, { status: 400 });
  }

  // Lo que ya está en la caché de Vercel ni llega aquí: el límite solo cuenta búsquedas que van a las tiendas.
  const limited = await rateLimit(RULES.search, clientIp(request.headers));
  if (!limited.ok) return tooManyRequests(limited);

  try {
    const found = await searchDeals(q, category);
    // Lo que la gente busca también alimenta el historial (y el precio de hoy de sus alertas).
    after(() => recordPrices(found.deals).catch((err) => console.warn("[historial] búsqueda:", err instanceof Error ? err.message : err)));
    const result = await withInsights(found);
    return Response.json(result, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=300" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al consultar las tiendas";
    return Response.json({ error: message }, { status: 502 });
  }
}
