import { OG_SIZE, ogCard } from "@/lib/og-card";

export const alt = "pilas. — Las mejores ofertas de Colombia, con IVA incluido";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Imagen al compartir cualquier página que no tenga la suya. */
export default function Image() {
  return ogCard({ title: "¡Pilas! Las mejores ofertas,", highlight: "con IVA incluido." });
}
