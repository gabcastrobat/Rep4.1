import type { NextConfig } from "next";

/**
 * Cabeceras de seguridad para todas las rutas. No hay una CSP de scripts completa: la app carga imágenes de
 * decenas de tiendas y un script en línea para el tema, y una CSP mal armada rompe el sitio sin avisar.
 * Lo que sí va: nadie puede meter pilas. en un iframe (clickjacking sobre el botón de pagar), no se adivinan tipos
 * de archivo y el navegador no comparte la URL completa con otros sitios.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
