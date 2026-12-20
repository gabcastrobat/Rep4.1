import { ImageResponse } from "next/og";
import { STORES } from "./stores";

/** Tamaño de las imágenes para compartir (Open Graph). */
export const OG_SIZE = { width: 1200, height: 630 };

const LIME = "#c8f135";

/**
 * Imagen para compartir en WhatsApp, X o Facebook: el logo, un título grande con la última parte resaltada y una
 * línea de pie. La usan la portada y las páginas de /ofertas.
 */
export function ogCard({ title, highlight, footer }: { title: string; highlight: string; footer?: string }): ImageResponse {
  const long = title.length + highlight.length > 46;
  const fontSize = long ? 68 : 84;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#0c0e0b",
          color: "#f4f3ec",
        }}
      >
        <div style={{ display: "flex", fontSize: 56, fontWeight: 700 }}>
          pilas<span style={{ color: LIME }}>.</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize, fontWeight: 700, lineHeight: 1.05 }}>{title}</div>
          <div style={{ display: "flex", marginTop: 8 }}>
            <span style={{ fontSize, fontWeight: 700, lineHeight: 1.05, background: LIME, color: "#12150f", padding: "0 16px" }}>
              {highlight}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#a3a69b" }}>
          {footer ?? `Tecnología · Ropa · Libros · Videojuegos — ${STORES.length} tiendas en un solo lugar`}
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
