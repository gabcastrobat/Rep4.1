import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { AccountProvider } from "@/components/AccountContext";
import { AffiliateProvider } from "@/components/AffiliateContext";
import { CartProvider } from "@/components/CartContext";
import { activeAffiliateIds } from "@/lib/affiliates";
import { siteConfig } from "@/lib/site-config";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pilas · Ofertas con IVA incluido",
  description:
    "Las mejores ofertas de tecnología, ropa de mujer y hombre, libros y videojuegos en tiendas colombianas, en tiempo real y con el precio final en pesos, impuestos incluidos.",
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
