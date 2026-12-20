import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { deleteAlert, listAlerts, MAX_ALERTS, parsePrice, retargetAlert, type PriceAlert } from "@/lib/alerts";
import { currentUser } from "@/lib/auth";
import { hasDatabase } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { formatCop, formatDateTime, formatDay } from "@/lib/format";
import { outboundHref } from "@/lib/outbound";

export const metadata: Metadata = { title: "Mis alertas de precio · pilas.", robots: { index: false } };

async function owner(): Promise<string> {
  const user = await currentUser();
  if (!user) redirect("/entrar?next=/alertas");
  return user.id;
}

async function removeAlert(formData: FormData) {
  "use server";
  const userId = await owner();
  const id = Number(formData.get("id"));
  if (Number.isSafeInteger(id) && id > 0) await deleteAlert(userId, id);
  revalidatePath("/alertas");
}

async function changeTarget(formData: FormData) {
  "use server";
  const userId = await owner();
  const id = Number(formData.get("id"));
  const target = parsePrice(String(formData.get("target") ?? ""));
  if (!Number.isSafeInteger(id) || id <= 0 || !(target > 0) || !(await retargetAlert(userId, id, target))) {
    redirect("/alertas?error=meta");
  }
  revalidatePath("/alertas");
  redirect("/alertas");
}

/** Las alertas de precio del usuario: qué vigila, a cuánto está y cuándo le avisamos. */
export default async function AlertasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await owner();
  const sp = await searchParams;
  const alerts = hasDatabase() ? await listAlerts(userId) : [];
  const active = alerts.filter((a) => a.active).length;

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pb-20 sm:px-6">
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight">Mis alertas de precio</h1>
        <p className="mt-2 text-sm text-muted">
          Cada mañana revisamos el precio de lo que vigilas. Si llega a tu meta te escribimos un correo y la alerta queda cumplida.
          Tienes {active} de {MAX_ALERTS} activas.
        </p>
        {!emailConfigured() ? (
          <p className="mt-3 rounded-xl border border-warn/40 px-3 py-2 text-xs text-warn">
            Los correos de alerta están apagados por ahora: verás aquí cuando un producto llegue a tu meta.
          </p>
        ) : null}
        {sp.error === "meta" ? (
          <p role="alert" className="mt-3 rounded-xl border border-hot/40 px-3 py-2 text-sm text-hot">
            No se pudo cambiar la meta: escribe un precio en pesos (por ejemplo 1.500.000) o borra alguna alerta si ya tienes {MAX_ALERTS}{" "}
            activas.
          </p>
        ) : null}

        {alerts.length ? (
          <ul className="mt-6 space-y-3">
            {alerts.map((a) => (
              <AlertRow key={a.id} alert={a} />
            ))}
          </ul>
        ) : (
          <div className="mt-8 rounded-3xl border border-dashed border-line p-8 text-center">
            <p className="font-display text-xl font-semibold">Todavía no vigilas nada</p>
            <p className="mt-1 text-sm text-muted">
              En cualquier oferta toca la campana <span aria-hidden>🔔</span> y dinos a qué precio lo comprarías.
            </p>
            <Link href="/" className="mt-4 inline-block rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-[#12150f]">
              Ver ofertas
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

function status(a: PriceAlert): { label: string; tone: string } {
  if (!a.active && a.notifiedAt) return { label: `Te avisamos: bajó a ${formatCop(a.notifiedPrice ?? 0)}`, tone: "bg-lime text-[#12150f]" };
  if (a.lastPrice !== undefined && a.lastPrice > 0 && a.lastPrice <= a.target) return { label: "¡Llegó a tu meta!", tone: "bg-lime text-[#12150f]" };
  return { label: "Vigilando", tone: "bg-surface-2 text-muted" };
}

function AlertRow({ alert: a }: { alert: PriceAlert }) {
  const s = status(a);
  const gap = a.lastPrice !== undefined && a.lastPrice > a.target ? a.lastPrice - a.target : 0;
  return (
    <li className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex gap-4">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1">
          {a.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.image} alt="" className="size-full object-contain" />
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${s.tone}`}>{s.label}</span>
            <span className="text-muted">{a.storeName}</span>
          </p>
          <a href={outboundHref(a.url, "alerta")} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 line-clamp-2 text-sm font-medium hover:underline">
            {a.title}
          </a>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-xs tabular">
            <div>
              <dt className="text-muted">Meta</dt>
              <dd className="font-semibold">{formatCop(a.target)}</dd>
            </div>
            <div>
              <dt className="text-muted">{a.lastSeenDay ? `Precio el ${formatDay(a.lastSeenDay)}` : "Precio al crearla"}</dt>
              <dd className="font-semibold">{formatCop(a.lastPrice ?? a.createdPrice)}</dd>
            </div>
            <div>
              <dt className="text-muted">Falta</dt>
              <dd className="font-semibold">{gap ? formatCop(gap) : "—"}</dd>
            </div>
          </dl>
          {a.notifiedAt ? <p className="mt-1 text-[11px] text-muted">Aviso enviado el {formatDateTime(a.notifiedAt)}.</p> : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <form action={changeTarget} className="flex flex-1 items-end gap-2">
          <input type="hidden" name="id" value={a.id} />
          <label className="flex-1 text-xs text-muted">
            {a.active ? "Cambiar la meta" : "Vigilar otra vez con meta"}
            <input
              name="target"
              defaultValue={new Intl.NumberFormat("es-CO").format(a.target)}
              inputMode="numeric"
              className="mt-1 block w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-sm text-ink tabular"
            />
          </label>
          <button type="submit" className="rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-bg hover:opacity-90">
            Guardar
          </button>
        </form>
        <form action={removeAlert}>
          <input type="hidden" name="id" value={a.id} />
          <button type="submit" className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:border-hot/50 hover:text-hot">
            Borrar
          </button>
        </form>
      </div>
    </li>
  );
}
