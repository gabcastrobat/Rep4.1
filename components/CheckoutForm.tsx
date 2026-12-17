"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { isPayableStore } from "@/lib/cart";
import type { CheckoutProblem, Shipping } from "@/lib/checkout";
import { formatCop } from "@/lib/format";
import { formatRate, type Quote } from "@/lib/pricing";
import { useCart } from "./CartContext";

type FieldErrors = Partial<Record<keyof Shipping | "terms", string>>;

const FIELDS: { name: keyof Shipping; label: string; autoComplete: string; inputMode?: "numeric" | "tel"; wide?: boolean; placeholder?: string }[] = [
  { name: "fullName", label: "Nombre completo", autoComplete: "name", wide: true },
  { name: "legalId", label: "Cédula", autoComplete: "off", inputMode: "numeric" },
  { name: "phone", label: "Celular", autoComplete: "tel-national", inputMode: "tel", placeholder: "300 123 4567" },
  { name: "address", label: "Dirección", autoComplete: "street-address", wide: true, placeholder: "Calle 00 # 00-00, apto…" },
  { name: "city", label: "Ciudad", autoComplete: "address-level2" },
  { name: "region", label: "Departamento", autoComplete: "address-level1" },
];

export function CheckoutForm({ userName, commissionRate, testMode }: { userName: string; commissionRate: number; testMode: boolean }) {
  const { items, setOpen } = useCart();
  const payable = useMemo(() => items.filter((x) => isPayableStore(x.storeId)), [items]);
  const ready = payable.filter((x) => x.variantId);
  const missing = payable.length - ready.length;
  const elsewhere = items.length - payable.length;
  const payload = useMemo(
    () => ready.map((x) => ({ id: x.id, storeId: x.storeId, url: x.url, image: x.image, variantId: x.variantId, qty: x.qty })),
    [ready],
  );
  const payloadKey = JSON.stringify(payload);

  const [quote, setQuote] = useState<Quote | null>(null);
  const [problems, setProblems] = useState<CheckoutProblem[]>([]);
  const [quoting, setQuoting] = useState(true);
  const [shipping, setShipping] = useState<Record<keyof Shipping, string>>({
    fullName: userName,
    legalId: "",
    phone: "",
    address: "",
    city: "",
    region: "",
    notes: "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Cotiza en vivo cada vez que cambia el carrito.
  useEffect(() => {
    const body = JSON.parse(payloadKey) as unknown[];
    if (!body.length) {
      setQuote(null);
      setProblems([]);
      setQuoting(false);
      return;
    }
    let alive = true;
    setQuoting(true);
    const t = setTimeout(() => {
      fetch("/api/checkout/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items: body }) })
        .then(async (r) => {
          const data = (await r.json()) as { quote?: Quote; problems?: CheckoutProblem[]; error?: string };
          if (!alive) return;
          if (r.status === 401) {
            window.location.assign("/entrar?next=/checkout");
            return;
          }
          if (!r.ok || !data.quote) {
            setMessage(data.error ?? "No pudimos confirmar los precios. Intenta otra vez.");
            return;
          }
          setMessage(null);
          setQuote(data.quote);
          setProblems(data.problems ?? []);
        })
        .catch(() => alive && setMessage("No pudimos confirmar los precios. Revisa tu conexión."))
        .finally(() => alive && setQuoting(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [payloadKey]);

  const problemFor = (id: string) => problems.find((p) => p.id === id)?.message;
  const general = problems.filter((p) => !p.id);
  const blocked = quoting || paying || !quote?.lines.length || problems.length > 0 || missing > 0 || !acceptedTerms;

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (blocked || !quote) return;
    setPaying(true);
    setMessage(null);
    setErrors({});
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: payload, shipping, expectedTotal: quote.total, acceptedTerms }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      if (res.status === 401) {
        window.location.assign("/entrar?next=/checkout");
        return;
      }
      if (data.fields) setErrors(data.fields);
      if (data.quote) setQuote(data.quote);
      if (data.problems) setProblems(data.problems);
      setMessage(data.error ?? "No pudimos iniciar el pago");
    } catch {
      setMessage("No pudimos iniciar el pago. Revisa tu conexión.");
    }
    setPaying(false);
  }

  if (!items.length || !payable.length) {
    return (
      <div className="mt-10 rounded-3xl border border-dashed border-line p-8 text-center">
        <p className="font-display text-xl font-semibold">No hay productos para pagar en pilas.</p>
        <p className="mt-1 text-sm text-muted">
          {items.length
            ? "Los productos de tu carrito son de tiendas que se pagan directo allá."
            : "Agrega ofertas de tiendas como Gef, Studio F o Panamericana."}
        </p>
        <Link href="/" className="mt-4 inline-block rounded-xl bg-lime px-4 py-2.5 text-sm font-bold text-[#12150f]">
          Ver ofertas
        </Link>
      </div>
    );
  }

  const input =
    "mt-1 w-full rounded-xl border bg-bg px-3 py-2.5 text-sm outline-none transition focus:border-ink/60 focus-visible:ring-2 focus-visible:ring-lime";

  return (
    <form onSubmit={pay} className="mt-8 grid gap-6 lg:grid-cols-[1fr_400px]" noValidate>
      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="envio">
        <h2 id="envio" className="font-display text-xl font-bold">
          ¿A dónde te lo mandamos?
        </h2>
        <p className="mt-1 text-xs text-muted">Usamos estos datos solo para hacer los pedidos en cada tienda a tu nombre.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <label key={f.name} className={`text-sm font-medium ${f.wide ? "sm:col-span-2" : ""}`}>
              {f.label}
              <input
                name={f.name}
                value={shipping[f.name]}
                onChange={(e) => setShipping((s) => ({ ...s, [f.name]: e.target.value }))}
                autoComplete={f.autoComplete}
                inputMode={f.inputMode}
                placeholder={f.placeholder}
                required
                aria-invalid={!!errors[f.name]}
                className={`${input} ${errors[f.name] ? "border-hot" : "border-line"}`}
              />
              {errors[f.name] ? <span className="mt-1 block text-xs font-semibold text-hot">{errors[f.name]}</span> : null}
            </label>
          ))}
          <label className="text-sm font-medium sm:col-span-2">
            Notas para la entrega <span className="font-normal text-muted">(opcional)</span>
            <textarea
              name="notes"
              value={shipping.notes}
              onChange={(e) => setShipping((s) => ({ ...s, notes: e.target.value }))}
              rows={2}
              maxLength={200}
              className={`${input} border-line`}
            />
          </label>
        </div>
      </section>

      <aside className="h-fit rounded-3xl bg-ink p-5 text-bg sm:p-6 lg:sticky lg:top-6" aria-label="Resumen del pago">
        <h2 className="font-display text-xl font-bold">Tu pedido</h2>
        <ul className="mt-3 divide-y divide-bg/15">
          {payable.map((x) => {
            const line = quote?.lines.find((l) => l.id === x.id);
            const problem = problemFor(x.id);
            return (
              <li key={x.id} className="flex gap-3 py-3">
                <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-1">
                  {x.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={x.image} alt="" className="size-full object-contain" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="line-clamp-2 leading-snug">{x.title}</p>
                  <p className="mt-0.5 text-xs opacity-60">
                    {x.storeName}
                    {(line?.variantTitle ?? x.variantTitle) && (line?.variantTitle ?? x.variantTitle) !== "Única"
                      ? ` · ${line?.variantTitle ?? x.variantTitle}`
                      : ""}{" "}
                    · {x.qty} und.
                  </p>
                  {!x.variantId ? <p className="mt-1 text-xs font-semibold text-lime">Falta elegir talla</p> : null}
                  {problem ? <p className="mt-1 text-xs font-semibold text-[#ff8a7a]">{problem}</p> : null}
                  {line && line.unitPrice !== x.price ? (
                    <p className="mt-1 text-xs text-lime">Precio actualizado por la tienda</p>
                  ) : null}
                </div>
                <p className="shrink-0 text-sm font-semibold tabular">
                  {line ? formatCop(line.unitPrice * line.qty) : quoting ? "…" : "—"}
                </p>
              </li>
            );
          })}
        </ul>

        {missing || problems.length ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-2 w-full rounded-xl border border-bg/30 px-3 py-2 text-xs font-semibold hover:bg-bg/10"
          >
            Arreglar en el carrito
          </button>
        ) : null}
        {general.map((p) => (
          <p key={p.message} className="mt-2 text-xs font-semibold text-[#ff8a7a]">
            {p.message}
          </p>
        ))}

        <dl className="mt-4 space-y-1.5 border-t border-bg/15 pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="opacity-70">Productos (con IVA)</dt>
            <dd className="tabular">{quote ? formatCop(quote.subtotal) : "…"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="opacity-70">Servicio pilas. ({formatRate(quote?.commissionRate ?? commissionRate)})</dt>
            <dd className="tabular">{quote ? formatCop(quote.commission) : "…"}</dd>
          </div>
          <div className="flex items-baseline justify-between pt-2">
            <dt className="font-semibold">Total</dt>
            <dd className="font-display text-3xl font-bold tabular">{quote ? formatCop(quote.total) : "…"}</dd>
          </div>
        </dl>

        <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed">
          <input
            type="checkbox"
            name="acceptedTerms"
            checked={acceptedTerms}
            onChange={(e) => {
              setAcceptedTerms(e.target.checked);
              setErrors((prev) => ({ ...prev, terms: undefined }));
            }}
            required
            aria-invalid={errors.terms ? true : undefined}
            className="mt-0.5 size-4 shrink-0 accent-lime"
          />
          <span>
            Acepto los{" "}
            <Link href="/terminos" target="_blank" className="font-semibold underline">
              términos y condiciones
            </Link>{" "}
            y autorizo el tratamiento de mis datos según la{" "}
            <Link href="/privacidad" target="_blank" className="font-semibold underline">
              política de datos
            </Link>
            .
          </span>
        </label>

        {message ? <p className="mt-3 rounded-xl bg-hot/20 px-3 py-2 text-xs font-semibold">{message}</p> : null}

        <button
          type="submit"
          disabled={blocked}
          className="mt-4 w-full rounded-xl bg-lime px-4 py-3.5 text-sm font-bold text-[#12150f] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bg"
        >
          {paying ? "Abriendo Wompi…" : quoting ? "Confirmando precios…" : `Pagar ${quote ? formatCop(quote.total) : ""} con Wompi`}
        </button>
        <p className="mt-3 text-[11px] leading-relaxed opacity-60">
          Tarjeta, PSE, Nequi o Bancolombia. El envío no va incluido: si una tienda lo cobra, te escribimos antes de comprar.
          {elsewhere ? ` ${elsewhere} ${elsewhere === 1 ? "producto queda" : "productos quedan"} en tu carrito para comprar directo en su tienda.` : ""}
        </p>
        {testMode ? (
          <p className="mt-3 rounded-xl border border-dashed border-lime/60 px-3 py-2 text-[11px] leading-relaxed">
            <strong className="text-lime">Modo prueba:</strong> no se cobra plata real. Usa la tarjeta 4242 4242 4242 4242,
            cualquier fecha futura y CVC 123 (aprobada) o 4111 1111 1111 1111 (rechazada).
          </p>
        ) : null}
      </aside>
    </form>
  );
}
