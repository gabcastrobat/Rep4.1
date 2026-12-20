import { OG_SIZE, ogCard } from "@/lib/og-card";
import { categoryPage } from "@/lib/seo";

export const alt = "Ofertas de hoy en pilas., con IVA incluido";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ categoria: string }> }) {
  const page = categoryPage((await params).categoria);
  return ogCard({ title: page?.h1 ?? "Las mejores ofertas", highlight: "hoy, con IVA incluido." });
}
