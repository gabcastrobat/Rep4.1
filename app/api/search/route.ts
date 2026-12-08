import type { NextRequest } from "next/server";
import { searchDeals } from "@/lib/deals";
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

  try {
    const result = await searchDeals(q, category);
    return Response.json(result, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=300" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al consultar las tiendas";
    return Response.json({ error: message }, { status: 502 });
  }
}
