import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/email";

/** Los buscadores ven las ofertas, no las cuentas, los pagos ni el panel. */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/checkout", "/pedidos", "/alertas", "/entrar"],
    },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
