import { currentUser } from "@/lib/auth";
import { buildQuote, commissionRate, parseCheckoutItems } from "@/lib/checkout";
import { rateLimit, RULES, tooManyRequests } from "@/lib/rate-limit";

/**
 * POST /api/checkout/quote  { items: [{ id, storeId, url, image?, variantId, qty }] }
 * Desglose con precios en vivo de cada tienda + comisión de pilas. Lo que no se puede cobrar va en `problems`.
 * Cada cotización consulta hasta 30 productos en sus tiendas: pide sesión y tiene límite por usuario.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Entra con tu cuenta para cotizar" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const limited = await rateLimit(RULES.quote, `user:${user.id}`);
  if (!limited.ok) return tooManyRequests(limited);

  const body = (await request.json().catch(() => null)) as { items?: unknown } | null;
  const { items, problems } = parseCheckoutItems(body?.items);
  const live = await buildQuote(items, commissionRate());
  return Response.json({ quote: live.quote, problems: [...problems, ...live.problems] }, { headers: { "Cache-Control": "no-store" } });
}
