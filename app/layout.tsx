import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { AccountProvider } from "@/components/AccountContext";
import { AffiliateProvider } from "@/components/AffiliateContext";
import { CartProvider } from "@/components/CartContext";
import { activeAffiliateIds } from "@/lib/affiliates";
import { siteUrl } from "@/lib/email";
import { OPEN_GRAPH } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import "./globals.css";

const description =
  "Las mejores ofertas de tecnología, ropa de mujer y hombre, libros y videojuegos en tiendas colombianas, en tiempo real y con el precio final en pesos, impuestos incluidos.";
const base = siteUrl();

export const metadata: Metadata = {
  // Con el dominio público, las URLs de Open Graph y las canónicas salen absolutas.
  ...(base ? { metadataBase: new URL(base) } : {}),
  title: "Pilas · Ofertas con IVA incluido",
  description,
  applicationName: "pilas.",
  openGraph: { ...OPEN_GRAPH, title: "pilas. · Las mejores ofertas, con IVA incluido", description },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0e0b" },
  ],
};

// Se ejecuta antes de pintar para evitar el parpadeo de tema.
const themeScript = `(function(){try{var t=localStorage.getItem('pilas-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="grain min-h-dvh">
        <AccountProvider config={siteConfig()}>
          <AffiliateProvider ids={activeAffiliateIds()}>
            <CartProvider>{children}</CartProvider>
          </AffiliateProvider>
        </AccountProvider>
        <Analytics />
      </body>
    </html>
  );
}
