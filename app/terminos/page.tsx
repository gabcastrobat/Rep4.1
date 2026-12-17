import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { LegalPage } from "@/components/LegalPage";
import { legalInfo } from "@/lib/legal";
import { formatRate, parseCommissionRate } from "@/lib/pricing";

export const metadata: Metadata = { title: "Términos y condiciones · pilas." };

/*
 * BORRADOR para revisión de un abogado. Se basa en el Estatuto del Consumidor (Ley 1480 de 2011), en especial las
 * ventas a distancia y el derecho de retracto (art. 47). Si cambias el texto, sube LEGAL_VERSION en lib/legal.ts.
 */
export default async function TerminosPage() {
  await connection();
  const l = legalInfo();
  const rate = formatRate(parseCommissionRate(process.env.COMMISSION_RATE));
  return (
    <LegalPage title="Términos y condiciones">
      <p>
        Estos términos aplican a quien usa pilas., operado por {l.name} ({l.id}), con domicilio en {l.city}, Colombia. Contacto:{" "}
        <strong>{l.email}</strong>. Al usar el sitio, y en particular al pagar un pedido, aceptas estos términos y la{" "}
        <Link href="/privacidad" className="underline">
          política de tratamiento de datos
        </Link>
        .
      </p>

      <h2>1. Qué es pilas.</h2>
      <p>
        pilas. reúne ofertas publicadas por tiendas colombianas y servicios digitales y muestra su precio final en pesos, con el
        desglose de impuestos. Los precios, fotos y descripciones son de cada tienda y pueden cambiar en cualquier momento; el
        desglose de impuestos es una estimación informativa.
      </p>

      <h2>2. Dos formas de comprar</h2>
      <ul>
        <li>
          <strong>Directo en la tienda:</strong> al tocar una oferta o “Pagar en …” vas al sitio de la tienda. Esa compra es entre
          tú y la tienda, con sus propios términos. Algunos enlaces son de afiliado: la tienda nos puede pagar una comisión, sin
          costo extra para ti.
        </li>
        <li>
          <strong>Pagar en pilas.:</strong> nos pagas a nosotros el precio de cada producto en su tienda más un cargo de servicio,
          y nosotros compramos cada producto a tu nombre y lo hacemos enviar a tu dirección. Lo que sigue aplica a esta modalidad.
        </li>
      </ul>

      <h2>3. Precio y cargo de servicio</h2>
      <ul>
        <li>
          Antes de cobrar confirmamos el precio en vivo con cada tienda. Si cambió desde que lo viste, te mostramos el total nuevo
          y decides si sigues.
        </li>
        <li>El cargo de servicio de pilas. es del {rate} sobre el valor de los productos y se muestra antes de pagar.</li>
        <li>
          El envío no está incluido. Si una tienda lo cobra, te escribimos antes de comprar para que decidas si lo pagas o
          cancelamos ese producto con reembolso.
        </li>
        <li>El pago lo procesa Wompi. pilas. no ve ni guarda los datos de tu tarjeta o cuenta.</li>
      </ul>

      <h2>4. Compra en las tiendas y entrega</h2>
      <ul>
        <li>
          Compramos cada producto después de que tu pago queda aprobado. Te avisamos por correo cuando lo compramos y cuando va
          en camino.
        </li>
        <li>
          Si al momento de comprar un producto ya no está disponible o subió de precio, te avisamos y te devolvemos lo que
          pagaste por ese producto (con su parte del cargo de servicio), salvo que prefieras pagar la diferencia.
        </li>
        <li>
          Cada tienda despacha por su cuenta, así que un pedido puede llegar en varios paquetes y en fechas distintas. Los
          plazos de entrega son los de cada tienda.
        </li>
      </ul>

      <h2>5. Derecho de retracto</h2>
      <p>
        Por ser una venta a distancia, tienes derecho a retractarte de la compra dentro de los <strong>5 días hábiles</strong>{" "}
        siguientes a la entrega del producto (artículo 47 de la Ley 1480 de 2011). Escríbenos a <strong>{l.email}</strong>. El
        producto debe devolverse en las mismas condiciones en que lo recibiste; los costos de transporte de la devolución corren por
        tu cuenta. Te reembolsamos el dinero a más tardar 30 días calendario después de que ejerzas el derecho.
      </p>
      <p>
        No aplica a los casos que excluye la ley, como prendas de uso personal que por higiene no pueden devolverse, bienes
        hechos a la medida o productos que se deterioran rápido.
      </p>

      <h2>6. Garantía y devoluciones</h2>
      <p>
        Los productos tienen la garantía legal y la que ofrezca cada fabricante o tienda. Si algo llega defectuoso, distinto o
        incompleto, escríbenos a <strong>{l.email}</strong> y gestionamos la garantía o el cambio con la tienda.
      </p>

      <h2>7. Cancelaciones y reembolsos</h2>
      <p>
        Puedes cancelar un pedido sin costo mientras no hayamos comprado los productos en la tienda. Los reembolsos se hacen por
        el mismo medio de pago, en el tiempo que tome Wompi y tu banco.
      </p>

      <h2>8. Tu cuenta</h2>
      <p>
        Entras con tu cuenta de Google. Eres responsable de lo que se haga desde ella y de que los datos de envío sean correctos.
      </p>

      <h2>9. Responsabilidad</h2>
      <p>
        Respondemos por comprar lo que pediste al precio confirmado y por entregarte lo que pagaste. No respondemos por errores de
        las tiendas en sus fotos o descripciones, aunque te ayudamos a reclamar ante ellas. Nada en estos términos limita los
        derechos que te da el Estatuto del Consumidor.
      </p>

      <h2>10. Quejas</h2>
      <p>
        Escríbenos a <strong>{l.email}</strong>. Si no quedas conforme, puedes acudir a la Superintendencia de Industria y
        Comercio (SIC).
      </p>

      <h2>11. Cambios</h2>
      <p>
        Podemos actualizar estos términos; la versión vigente es la publicada aquí, con su fecha. Cada pedido queda sujeto a la
        versión que aceptaste al pagarlo.
      </p>
    </LegalPage>
  );
}
