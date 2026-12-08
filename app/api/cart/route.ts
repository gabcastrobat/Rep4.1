import { currentUser } from "@/lib/auth";
import { parseCart } from "@/lib/cart";
import { hasDatabase } from "@/lib/db";
import { loadCart, MAX_SAVED_ITEMS, saveCart } from "@/lib/users";

/** GET / PUT /api/cart: el carrito del usuario guardado en Neon, para tenerlo en cualquier dispositivo. */

async function owner() {
  if (!hasDatabase()) return null;
  return currentUser();
}

export async function GET() {
  const user = await owner();
  if (!user) return Response.json({ error: "Sin sesión" }, { status: 401 });
  return Response.json({ items: await loadCart(user.id) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const user = await owner();
  if (!user) return Response.json({ error: "Sin sesión" }, { status: 401 });
  const text = await request.text();
  if (text.length > 200_000) return Response.json({ error: "Carrito demasiado grande" }, { status: 413 });
  const body = (() => {
    try {
      return JSON.parse(text) as { items?: unknown };
    } catch {
      return null;
    }
  })();
  const items = parseCart(JSON.stringify(body?.items ?? [])).slice(0, MAX_SAVED_ITEMS);
  await saveCart(user.id, items);
  return Response.json({ ok: true, count: items.length });
}
