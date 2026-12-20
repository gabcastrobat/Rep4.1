import { OG_SIZE, ogCard } from "@/lib/og-card";
import { capitalize, topicPage } from "@/lib/seo";
import { storesFor } from "@/lib/stores";
import type { Category } from "@/lib/types";

export const alt = "Ofertas de hoy en pilas., con IVA incluido";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ categoria: string; tema: string }> }) {
  const { categoria, tema } = await params;
  const topic = topicPage(categoria, tema);
  if (!topic) return ogCard({ title: "Las mejores ofertas,", highlight: "con IVA incluido." });
  const stores = storesFor(categoria as Category).length;
  return ogCard({
    title: `${capitalize(topic.name)} en oferta`,
    highlight: "hoy, con IVA incluido.",
    footer: `Comparamos ${stores} tiendas colombianas · precio final en pesos`,
  });
}
