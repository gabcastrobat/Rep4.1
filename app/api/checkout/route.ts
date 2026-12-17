import { currentUser } from "@/lib/auth";
import { buildQuote, commissionRate, parseCheckoutItems, parseShipping } from "@/lib/checkout";
import { hasDatabase } from "@/lib/db";
import { LEGAL_VERSION } from "@/lib/legal";
import { createOrder } from "@/lib/orders";
import { checkoutUrl, newReference, wompiConfig } from "@/lib/wompi";

/**
 * POST /api/checkout  { items, shipping, expectedTotal, acceptedTerms }
 * Vuelve a cotizar en vivo, guarda el pedido (PENDING) en Neon y devuelve la URL del Web Checkout de Wompi.
 * Si el total cambió desde que el cliente lo vio, o algo se agotó, responde 409 con la cotización nueva.
 */
export async function POST(request: Request) {
  const wompi = wompiConfig();
  if (!hasDatabase() || !wompi) {
    return Response.json({ error: "Los pagos en pilas. todavía no están configurados" }, { status: 503 });
  }
  const user = await currentUser();
  if (!user) return Response.json({ error: "Entra con tu cuenta para pagar" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    items?: unknown;
    shipping?: unknown;
    expectedTotal?: unknown;
    acceptedTerms?: unknown;
  } | null;
  // Ley 1581 de 2012: sin autorización expresa no se guardan cédula, celular ni dirección.
  if (body?.acceptedTerms !== true) {
    return Response.json(
      { error: "Acepta los términos y la política de datos para pagar", fields: { terms: "Obligatorio" } },
      { status: 400 },
    );
  }
  const { shipping, errors } = parseShipping(body?.shipping);
  if (!shipping) return Response.json({ error: "Revisa los datos de envío", fields: errors }, { status: 400 });

  const parsed = parseCheckoutItems(body?.items);
  const { quote, problems } = await buildQuote(parsed.items, commissionRate());
  const allProblems = [...parsed.problems, ...problems];
  if (allProblems.length || !quote.lines.length) {
    return Response.json({ error: "Hay productos por revisar", quote, problems: allProblems }, { status: 409 });
  }
  if (quote.total !== body?.expectedTotal) {
    return Response.json(
      { error: "Los precios cambiaron en la tienda. Revisa el nuevo total.", quote, problems: [] },
      { status: 409 },
    );
  }

  const reference = newReference();
  await createOrder(user.id, reference, quote, shipping, LEGAL_VERSION);
  const origin = new URL(request.url).origin;
  const url = checkoutUrl(wompi, {
    reference,
    amountInCents: quote.total * 100,
    redirectUrl: `${origin}/pedidos/${reference}`,
    email: user.email || undefined,
    fullName: shipping.fullName,
    phone: shipping.phone,
    legalId: shipping.legalId,
    shipping: { addressLine1: shipping.address, city: shipping.city, region: shipping.region, phone: shipping.phone },
  });
  return Response.json({ reference, url });
}
