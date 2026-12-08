import { describe, expect, it } from "vitest";
import { checkoutUrl, integritySignature, newReference, parseTransaction, verifyEvent } from "@/lib/wompi";

// Ejemplo del cuerpo de `transaction.updated` de docs.wompi.co/docs/colombia/eventos.
const docEvent = (checksum: string) => ({
  event: "transaction.updated",
  data: {
    transaction: {
      id: "1234-1610641025-49201",
      amount_in_cents: 4490000,
      reference: "MZQ3X2DE2SMX",
      currency: "COP",
      payment_method_type: "NEQUI",
      status: "APPROVED",
    },
  },
  environment: "prod",
  signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum },
  timestamp: 1530291411,
});
const SECRET = "prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z";
// SHA256("1234-1610641025-49201APPROVED44900001530291411" + SECRET): la cadena del paso a paso de la doc.
// (El hash que muestra la doc es ilustrativo: "se obtiene por ejemplo…").
const CHECKSUM = "5A18EC5E8FDB7DF463E9F94774CBA8F583BA21BD04A09CEFF2EA68A4BC0AEFBE";

describe("wompi", () => {
  it("firma de integridad igual al ejemplo de la documentación", () => {
    expect(integritySignature("sk8-438k4-xmxm392-sn2m", 2490000, "COP", "prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6")).toBe(
      "37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5",
    );
  });

  it("acepta un evento bien firmado (mayúsculas o minúsculas)", () => {
    expect(verifyEvent(docEvent(CHECKSUM), SECRET)).toBe(true);
    expect(verifyEvent(docEvent(CHECKSUM.toLowerCase()), SECRET)).toBe(true);
  });

  it("rechaza eventos alterados o con otro secreto", () => {
    expect(verifyEvent(docEvent(CHECKSUM), "test_events_otro")).toBe(false);
    const tampered = docEvent(CHECKSUM);
    tampered.data.transaction.amount_in_cents = 100;
    expect(verifyEvent(tampered, SECRET)).toBe(false);
    expect(verifyEvent({ ...docEvent(CHECKSUM), timestamp: 1530291412 }, SECRET)).toBe(false);
    expect(verifyEvent(docEvent("abc"), SECRET)).toBe(false);
    expect(verifyEvent(null, SECRET)).toBe(false);
    // Una propiedad que apunta a un objeto no vale como firma.
    expect(verifyEvent({ ...docEvent(CHECKSUM), signature: { properties: ["transaction"], checksum: CHECKSUM } }, SECRET)).toBe(false);
  });

  it("lee la transacción y descarta estados desconocidos", () => {
    const tx = parseTransaction(docEvent(CHECKSUM).data.transaction);
    expect(tx).toMatchObject({ id: "1234-1610641025-49201", status: "APPROVED", amount_in_cents: 4490000, currency: "COP" });
    expect(parseTransaction({ ...docEvent(CHECKSUM).data.transaction, status: "PAGADO" })).toBeNull();
  });

  it("arma la URL del Web Checkout con monto, referencia y firma", () => {
    const url = new URL(
      checkoutUrl(
        { publicKey: "pub_test_abc", integritySecret: "test_integrity_xyz" },
        { reference: "PIL-1", amountInCents: 4_119_700, redirectUrl: "https://pilas.test/pedidos/PIL-1", email: "a@b.co" },
      ),
    );
    expect(url.origin + url.pathname).toBe("https://checkout.wompi.co/p/");
    expect(url.searchParams.get("public-key")).toBe("pub_test_abc");
    expect(url.searchParams.get("amount-in-cents")).toBe("4119700");
    expect(url.searchParams.get("currency")).toBe("COP");
    expect(url.searchParams.get("signature:integrity")).toBe(integritySignature("PIL-1", 4_119_700, "COP", "test_integrity_xyz"));
    expect(url.searchParams.get("customer-data:email")).toBe("a@b.co");
  });

  it("referencias únicas y con caracteres que Wompi acepta", () => {
    const a = newReference();
    expect(a).toMatch(/^PIL-[A-Z0-9]+-[A-Z0-9]{10}$/);
    expect(newReference()).not.toBe(a);
  });
});
