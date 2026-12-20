import { parseAlertInput, upsertAlert, MAX_ALERTS } from "@/lib/alerts";
import { currentUser } from "@/lib/auth";
import { siteConfig } from "@/lib/site-config";
import { rateLimit, RULES, tooManyRequests } from "@/lib/rate-limit";

/** POST /api/alerts: crea (o cambia) la alerta de precio de un producto para el usuario con sesión. */
export async function POST(request: Request) {
  if (!siteConfig().alertsEnabled) return Response.json({ error: "Las alertas de precio no están activas." }, { status: 404 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Entra con tu cuenta para crear alertas." }, { status: 401 });

  const limited = await rateLimit(RULES.alerts, user.id);
  if (!limited.ok) return tooManyRequests(limited);

  const text = await request.text();
  if (text.length > 10_000) return Response.json({ error: "Petición demasiado grande." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Petición inválida." }, { status: 400 });
  }
  const input = parseAlertInput(body);
  if (!input.ok) return Response.json({ error: input.error }, { status: 400 });

  const result = await upsertAlert(user.id, input.value);
  if (!result.ok) {
    return Response.json(
      { error: `Ya tienes ${MAX_ALERTS} alertas activas. Borra alguna en Mis alertas para crear otra.` },
      { status: 409 },
    );
  }
  return Response.json(
    { ok: true, created: result.created, alert: { id: result.alert.id, target: result.alert.target }, email: user.email },
    { status: result.created ? 201 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
