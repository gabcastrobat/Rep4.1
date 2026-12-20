/**
 * Datos de quien responde por pilas. en los términos y la política de datos. Van en variables de entorno para
 * no dejarlos en el código:
 * - LEGAL_NAME: nombre de la persona o empresa responsable (p. ej. "Pilas Ofertas S.A.S.").
 * - LEGAL_ID: cédula o NIT.
 * - LEGAL_CITY: ciudad del domicilio.
 * - CONTACT_EMAIL: correo para consultas, reclamos y ejercer los derechos sobre los datos.
 *
 * Mientras falten, las páginas lo dicen en el lugar del dato. Hay que llenarlas antes de cobrar con llaves de producción.
 */

/** Cambia esta versión cuando cambie el texto de los términos o de la política: queda guardada en cada pedido. */
export const LEGAL_VERSION = "2026-12-20";

export interface LegalInfo {
  name: string;
  id: string;
  city: string;
  email: string;
  /** Faltan datos: se muestran como pendientes. */
  incomplete: boolean;
}

export function legalInfo(): LegalInfo {
  const name = process.env.LEGAL_NAME?.trim() ?? "";
  const id = process.env.LEGAL_ID?.trim() ?? "";
  const city = process.env.LEGAL_CITY?.trim() ?? "";
  const email = process.env.CONTACT_EMAIL?.trim() ?? "";
  return {
    name: name || "[pendiente: nombre del responsable]",
    id: id || "[pendiente: cédula o NIT]",
    city: city || "[pendiente: ciudad]",
    email: email || "[pendiente: correo de contacto]",
    incomplete: !(name && id && city && email),
  };
}
