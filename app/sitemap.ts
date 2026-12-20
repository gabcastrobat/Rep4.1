import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/email";
import { CATEGORY_PAGES, TOPIC_PAGES } from "@/lib/seo";

/** Las páginas públicas. Sin dominio configurado (SITE_URL o el de producción de Vercel) queda vacío. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  if (!base) return [];
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${base}/ofertas`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    ...CATEGORY_PAGES.map((c) => ({ url: `${base}/ofertas/${c.slug}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.9 })),
    ...TOPIC_PAGES.map((t) => ({ url: `${base}/ofertas/${t.category}/${t.slug}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
    { url: `${base}/suscripciones`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/terminos`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${base}/privacidad`, changeFrequency: "yearly", priority: 0.1 },
  ];
}
