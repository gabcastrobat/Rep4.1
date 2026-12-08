import type { NextRequest } from "next/server";
import { storeById } from "@/lib/stores";
import type { CartVariant } from "@/lib/cart";

const UA = "Mozilla/5.0 (compatible; PilasOfertas/1.0; +https://vercel.app)";
const HANDLE = /^[a-z0-9][a-z0-9_-]{0,200}$/i;

interface ShopifyJsVariant {
  id: number;
  title: string;
  available: boolean;
  /** En centavos: 3999000 = $39.990. */
  price: number;
}

/**
 * GET /api/variants?store=<id>&handle=<handle>
 * Tallas y colores de un producto de una tienda Shopify, para elegir antes de pasar al checkout.
 * Lee `/products/<handle>.js` de la tienda (la misma API que usa su página de producto).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const store = storeById(params.get("store") ?? "");
  const handle = params.get("handle") ?? "";
  if (!store || store.kind !== "shopify" || !HANDLE.test(handle)) {
    return Response.json({ error: "Producto no válido" }, { status: 400 });
  }

  try {
    const res = await fetch(`https://${store.host}/products/${handle}.js`, {
      headers: { accept: "application/json", "user-agent": UA },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 300 },
    });
    if (!res.ok) throw new Error(res.status === 404 ? "La tienda ya no tiene este producto" : `HTTP ${res.status}`);
    const data = (await res.json()) as { variants?: ShopifyJsVariant[]; options?: { name: string }[] };
    if (!Array.isArray(data.variants)) throw new Error("Respuesta inesperada");

    const variants: CartVariant[] = data.variants.map((v) => ({
      id: v.id,
      // Shopify llama "Default Title" a la única variante de un producto sin tallas.
      title: v.title === "Default Title" ? "Única" : v.title,
      available: !!v.available,
      price: Math.round(v.price / 100),
    }));
    return Response.json(
      { option: data.options?.map((o) => o.name).join(" / ") || "Opción", variants },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=300" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return Response.json({ error: message }, { status: 502 });
  }
}
