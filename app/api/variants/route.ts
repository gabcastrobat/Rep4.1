import type { NextRequest } from "next/server";
import { clientIp, rateLimit, RULES, tooManyRequests } from "@/lib/rate-limit";
import { fetchVariants, VariantsError } from "@/lib/variants";

/**
 * GET /api/variants?store=<id>&url=<url del producto>
 * Tallas, colores, stock y precio en vivo de un producto de una tienda Shopify o VTEX, para elegir en el carrito.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const limited = await rateLimit(RULES.variants, clientIp(request.headers));
  if (!limited.ok) return tooManyRequests(limited);
  try {
    const { title, option, variants } = await fetchVariants(params.get("store") ?? "", params.get("url") ?? "");
    return Response.json(
      { title, option, variants },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=120" } },
    );
  } catch (err) {
    const status = err instanceof VariantsError ? err.status : 502;
    const message = err instanceof Error ? err.message : "Error";
    return Response.json({ error: message }, { status });
  }
}
