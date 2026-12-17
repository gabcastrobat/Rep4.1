import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";
import { SiteHeader } from "@/components/SiteHeader";
import { currentUser, isAdmin } from "@/lib/auth";
import { hasDatabase } from "@/lib/db";
import { ALERT_AFTER_DAYS, bogotaDay, failingStores, lastDays, recentHealth } from "@/lib/health";
import { STORES } from "@/lib/stores";

export const metadata: Metadata = { title: "Salud de las tiendas · admin · pilas.", robots: { index: false } };

const DAYS = 7;

/** Cuántos productos trajo cada tienda en la vitrina de cada día. Solo para los correos de ADMIN_EMAILS. */
export default async function AdminSaludPage() {
  const user = await currentUser();
  if (!user || !isAdmin(user.email) || !hasDatabase()) notFound();

  const today = bogotaDay();
  const rows = await recentHealth(DAYS, today);
  const days = lastDays(today, DAYS);
  const cell = new Map(rows.map((r) => [`${r.storeId}|${r.day}`, r]));
  const failing = new Set(failingStores(rows, today).map((s) => s.storeId));
  // Primero las que fallan, luego por nombre.
  const stores = [...STORES].sort((a, b) => Number(failing.has(b.id)) - Number(failing.has(a.id)) || a.name.localeCompare(b.name, "es"));
  const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", timeZone: "UTC" });

  return (
    <div className="relative z-10">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <AdminNav active="salud" />
        <h1 className="pt-4 font-display text-4xl font-bold tracking-tight">Salud de las tiendas</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Productos que trajo cada tienda para la vitrina de cada mañana. Una tienda que falla o trae 0 productos{" "}
          {ALERT_AFTER_DAYS} días seguidos casi siempre cambió su sitio o su API: llega un correo a ADMIN_EMAILS y hay que
          revisar su conector en <code>lib/</code>.
        </p>

        {failing.size ? (
          <p className="mt-4 rounded-xl bg-hot/10 px-3 py-2 text-sm font-semibold text-hot">
            {failing.size === 1 ? "1 tienda lleva" : `${failing.size} tiendas llevan`} {ALERT_AFTER_DAYS}+ días con problemas.
          </p>
        ) : rows.length ? (
          <p className="mt-4 rounded-xl bg-lime/20 px-3 py-2 text-sm font-semibold">Todas las tiendas respondieron en los últimos días.</p>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-line px-3 py-2 text-sm text-muted">
            Todavía no hay datos: aparecen después de la primera corrida del job diario (6:00 a. m.).
          </p>
        )}

        <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th scope="col" className="px-3 py-2 font-semibold">
                  Tienda
                </th>
                {days.map((d) => (
                  <th key={d} scope="col" className="px-2 py-2 text-right font-semibold whitespace-nowrap">
                    {shortDay(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stores.map((s) => (
                <tr key={s.id} className="border-b border-line last:border-0">
                  <th scope="row" className={`px-3 py-1.5 text-left font-medium whitespace-nowrap ${failing.has(s.id) ? "text-hot" : ""}`}>
                    {s.name}
                  </th>
                  {days.map((d) => {
                    const r = cell.get(`${s.id}|${d}`);
                    if (!r) {
                      return (
                        <td key={d} className="px-2 py-1.5 text-right text-muted">
                          ·
                        </td>
                      );
                    }
                    const bad = !r.ok || r.count === 0;
                    return (
                      <td
                        key={d}
                        title={r.error ?? undefined}
                        className={`px-2 py-1.5 text-right tabular ${bad ? "bg-hot/10 font-bold text-hot" : ""}`}
                      >
                        {r.ok ? r.count : "falla"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Pasa el mouse sobre una falla para ver el error. “·” = ese día no corrió el job.</p>
      </main>
    </div>
  );
}
