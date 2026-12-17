import Link from "next/link";

/** Pestañas del panel de admin. */
export function AdminNav({ active }: { active: "pedidos" | "salud" }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${on ? "bg-ink text-bg" : "border border-line hover:border-ink/40"}`}
    >
      {label}
    </Link>
  );
  return (
    <nav className="flex gap-2 pt-4" aria-label="Panel de admin">
      {tab("/admin/pedidos", "Pedidos", active === "pedidos")}
      {tab("/admin/salud", "Salud de las tiendas", active === "salud")}
    </nav>
  );
}
