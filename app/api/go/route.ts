import { after, userAgent, type NextRequest } from "next/server";
import { recordClick } from "@/lib/clicks";
import { withAffiliate } from "@/lib/affiliates";
import { parseOrigin, parseOutbound } from "@/lib/outbound";

/**
 * GET /api/go?u=<url de la tienda>&from=<tarjeta|destacado|…>
 * Registra el clic y redirige. Solo acepta destinos de `lib/stores.ts` y `lib/subscriptions.ts`.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const target = parseOutbound(params.get("u"));
  if (!target) {
    return new Response("Ese enlace no es de una tienda que pilas. conozca.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
    });
  }

  const from = parseOrigin(params.get("from"));
  const { url, affiliate } = withAffiliate(target.url, target.destination);
  // Los bots (vistas previas de WhatsApp, buscadores) siguen enlaces sin ser clics de nadie.
  if (!userAgent(request).isBot) {
    const headers = new Headers(request.headers);
    after(() => recordClick({ destination: target.destination, from, affiliate }, headers));
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: url.toString(),
      // Cada clic tiene que llegar al servidor para contarse.
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}
