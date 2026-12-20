import type { Metadata } from "next";
import { connection } from "next/server";
import { LegalPage } from "@/components/LegalPage";
import { legalInfo } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de tratamiento de datos · pilas." };

/*
 * BORRADOR para revisión de un abogado. Se basa en la Ley 1581 de 2012 y el Decreto 1377 de 2013 (compilado en el
 * Decreto 1074 de 2015). Si cambias el texto, sube LEGAL_VERSION en lib/legal.ts.
 */
export default async function PrivacidadPage() {
  await connection();
  const l = legalInfo();
  return (
    <LegalPage title="Política de tratamiento de datos personales">
      <p>
        Esta política explica qué datos personales recoge pilas., para qué los usa y cómo puedes conocerlos, corregirlos o pedir
        que se borren, conforme a la Ley 1581 de 2012 y sus decretos reglamentarios.
      </p>

      <h2>1. Responsable</h2>
      <p>
        {l.name}, identificado con {l.id}, con domicilio en {l.city}, Colombia. Contacto para todo lo relacionado con tus datos:{" "}
        <strong>{l.email}</strong>.
      </p>

      <h2>2. Qué datos recogemos</h2>
      <ul>
        <li>
          <strong>Si solo buscas ofertas:</strong> no te pedimos datos. Contamos visitas y clics hacia las tiendas de forma
          agregada (Vercel Web Analytics), sin cookies de rastreo publicitario. El carrito se guarda en tu navegador.
        </li>
        <li>
          <strong>Si entras con Google:</strong> tu nombre, correo, foto de perfil y el identificador de tu cuenta de Google.
          También guardamos tu carrito para que lo veas en cualquier dispositivo.
        </li>
        <li>
          <strong>Si creas una alerta de precio:</strong> el producto que vigilas (nombre, tienda, enlace e imagen), el precio
          al que quieres que te avisemos y la fecha en que te avisamos.
        </li>
        <li>
          <strong>Si pagas en pilas.:</strong> nombre completo, cédula, celular, dirección, ciudad, departamento y las notas de
          entrega, además de los productos del pedido y el resultado del pago. Los datos de tu tarjeta o cuenta bancaria{" "}
          <strong>no pasan por pilas.</strong>: los recibe directamente Wompi.
        </li>
        <li>
          <strong>Datos técnicos:</strong> para frenar abusos contamos cuántas búsquedas llegan desde una misma conexión. La
          dirección IP no se guarda tal cual, solo una huella cifrada (hash) que se borra al día siguiente.
        </li>
      </ul>

      <h2>3. Para qué los usamos</h2>
      <ul>
        <li>Comprar los productos a tu nombre en cada tienda y enviarlos a tu dirección.</li>
        <li>Cobrar el pedido a través de Wompi y confirmar el pago.</li>
        <li>Avisarte por correo el estado de tu pedido (pagado, comprado, en camino, entregado).</li>
        <li>Escribirte cuando un producto que vigilas llegue al precio que pediste. Solo te escribimos por las alertas que tú creas y puedes borrarlas cuando quieras en Mis alertas.</li>
        <li>Atender reclamos, garantías, devoluciones y el derecho de retracto.</li>
        <li>Cumplir obligaciones contables, tributarias y legales.</li>
        <li>Proteger el sitio de abusos y fraudes.</li>
      </ul>
      <p>No vendemos tus datos ni los usamos para publicidad de terceros.</p>

      <h2>4. Con quién los compartimos</h2>
      <p>Solo con quien hace falta para cumplir tu pedido o para que el sitio funcione:</p>
      <ul>
        <li>Las tiendas donde compramos tus productos (nombre, cédula, celular y dirección de entrega).</li>
        <li>Wompi (Bancolombia), que procesa el pago.</li>
        <li>Google, para el inicio de sesión.</li>
        <li>
          Proveedores de tecnología que guardan o procesan datos por encargo nuestro: Vercel (alojamiento), Neon (base de
          datos) y Resend (envío de correos). Algunos tienen sus servidores fuera de Colombia, por ejemplo en Estados Unidos; al
          aceptar esta política autorizas esa transferencia.
        </li>
        <li>Autoridades, cuando una ley o una orden lo exija.</li>
      </ul>

      <h2>5. Tus derechos</h2>
      <p>Como titular de los datos puedes:</p>
      <ul>
        <li>Conocer, actualizar y corregir tus datos.</li>
        <li>Pedir prueba de la autorización que nos diste.</li>
        <li>Saber cómo hemos usado tus datos.</li>
        <li>Revocar la autorización o pedir que borremos tus datos, salvo los que debamos conservar por ley (por ejemplo, los de facturación).</li>
        <li>Presentar quejas ante la Superintendencia de Industria y Comercio (SIC).</li>
        <li>Acceder gratis a tus datos.</li>
      </ul>

      <h2>6. Cómo ejercerlos</h2>
      <p>
        Escribe a <strong>{l.email}</strong> desde el correo de tu cuenta, indicando qué quieres hacer. Respondemos las consultas
        en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles, como fija la Ley 1581 de 2012. Si necesitamos más
        tiempo, te avisamos el motivo antes de que venza el plazo.
      </p>

      <h2>7. Cuánto tiempo los guardamos</h2>
      <p>
        Los datos de tu cuenta, tu carrito y tus alertas de precio, mientras la cuenta exista (una alerta que borras se borra
        de inmediato). Los datos de los pedidos, por el tiempo que exigen las
        normas contables y tributarias y el que haga falta para atender garantías y reclamos.
      </p>

      <h2>8. Seguridad</h2>
      <p>
        Usamos conexiones cifradas (HTTPS), acceso restringido al panel de pedidos y proveedores con controles de seguridad
        reconocidos. Ningún sistema es infalible: si ocurre un incidente que afecte tus datos, te avisaremos y lo reportaremos a la
        SIC como manda la ley.
      </p>

      <h2>9. Autorización</h2>
      <p>
        Al entrar con Google o al marcar la casilla de aceptación antes de pagar, nos autorizas a tratar tus datos para las
        finalidades de esta política. Guardamos la fecha y la versión de la política que aceptaste.
      </p>

      <h2>10. Cambios</h2>
      <p>
        Si cambiamos esta política, publicamos la versión nueva aquí con su fecha. Si el cambio es importante, te avisamos antes de
        aplicarlo.
      </p>
    </LegalPage>
  );
}
