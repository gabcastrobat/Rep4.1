import { buildQuote, commissionRate, parseCheckoutItems } from "@/lib/checkout";

/**
 * POST /api/checkout/quote  { items: [{ id, storeId, url, image?, variantId, qty }] }
 * Desglose con precios en vivo de cada tienda + comisión de pilas. Lo que no se puede cobrar va en `problems`.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { items?: unknown } | null;
  const { items, problems } = parseCheckoutItems(body?.items);
  const live = await buildQuote(items, commissionRate());
  return Response.json({ quote: live.quote, problems: [...problems, ...live.problems] }, { headers: { "Cache-Control": "no-store" } });
}
