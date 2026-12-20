import { formatCop } from "./format";
import { TAX_RULES, computerCap, mobileCap } from "./tax";
import type { Category, Deal } from "./types";

/**
 * Páginas para buscadores. La vitrina y la búsqueda se arman en el navegador, así que Google no ve casi nada en
 * `/?q=jean`. Estas páginas se generan en el servidor con ofertas reales:
 * - `/ofertas/<categoría>`: lo más rebajado del día en esa categoría (sale de la vitrina diaria).
 * - `/ofertas/<categoría>/<tema>`: una búsqueda fija ("portátil") en todas las tiendas de la categoría.
 * Cada tema apunta a búsquedas que la gente hace de verdad ("ofertas portátiles Colombia").
 */

/** Lo común de Open Graph: una página que define su propio `openGraph` reemplaza el del layout, así que lo repite. */
export const OPEN_GRAPH = { siteName: "pilas.", locale: "es_CO", type: "website" } as const;

export interface CategoryPage {
  category: Category;
  /** Segmento de la URL. */
  slug: string;
  /** Nombre corto para menús: "Tecnología". */
  name: string;
  h1: string;
  title: string;
  description: string;
}

export interface TopicPage {
  category: Category;
  slug: string;
  /** Lo que se busca en las tiendas. */
  query: string;
  /** Nombre en plural para los textos: "portátiles". */
  name: string;
  description: string;
  /** Palabras que sacan un producto del tema: "Parlante portátil" no es un portátil. */
  exclude?: string[];
}

export const CATEGORY_PAGES: CategoryPage[] = [
  {
    category: "tecnologia",
    slug: "tecnologia",
    name: "Tecnología",
    h1: "Ofertas de tecnología en Colombia",
    title: "Ofertas de tecnología hoy, con IVA incluido · pilas.",
    description:
      "Portátiles, celulares, televisores y audífonos con los mayores descuentos de hoy en tiendas colombianas. Precio final en pesos con el IVA desglosado.",
  },
  {
    category: "ropa",
    slug: "ropa",
    name: "Ropa",
    h1: "Ropa en oferta: mujer, hombre y niños",
    title: "Ropa en oferta hoy en marcas colombianas · pilas.",
    description:
      "Jeans, chaquetas, vestidos y tenis rebajados hoy en las marcas de ropa de Colombia, ordenados por el descuento real.",
  },
  {
    category: "libros",
    slug: "libros",
    name: "Libros",
    h1: "Libros en oferta, sin IVA",
    title: "Libros en oferta hoy en librerías colombianas · pilas.",
    description: "Novelas, libros infantiles y manga con descuento en librerías de Colombia. Los libros no pagan IVA: el precio es todo producto.",
  },
  {
    category: "juegos",
    slug: "juegos",
    name: "Juegos",
    h1: "Videojuegos en oferta y gratis",
    title: "Juegos en oferta y gratis hoy: Steam, PlayStation, Epic y GOG · pilas.",
    description:
      "Los juegos rebajados de hoy en Steam, PlayStation Store, Epic Games y GOG, con el precio final en pesos colombianos e impuestos incluidos.",
  },
];

const topic = (category: Category, slug: string, query: string, name: string, extra: string, exclude?: string[]): TopicPage => ({
  category,
  slug,
  query,
  name,
  description: `Ofertas de ${name} hoy en tiendas colombianas, comparadas en un solo lugar. ${extra}`,
  ...(exclude ? { exclude } : {}),
});

/** Accesorios que las tiendas devuelven al buscar el aparato. */
const PHONE_ACCESSORIES = ["forro", "funda", "case", "estuche", "cargador", "cable", "vidrio", "protector", "soporte", "adaptador", "lente"];

export const TOPIC_PAGES: TopicPage[] = [
  topic(
    "tecnologia",
    "portatiles",
    "portatil",
    "portátiles",
    `Los de hasta ${TAX_RULES.computerCapUvt} UVT (${formatCop(computerCap())}) no pagan IVA y te lo mostramos en cada precio.`,
    ["parlante", "altavoz", "cargador", "funda", "forro", "maletin", "morral", "mochila", "base", "soporte", "mouse", "teclado", "bateria", "estuche", "adaptador", "cable"],
  ),
  topic("tecnologia", "celulares", "celular", "celulares", `Hasta ${TAX_RULES.mobileCapUvt} UVT (${formatCop(mobileCap())}) no pagan IVA.`, PHONE_ACCESSORIES),
  topic("tecnologia", "iphone", "iphone", "iPhone", "Compara el precio del mismo iPhone entre tiendas.", PHONE_ACCESSORIES),
  topic("tecnologia", "televisores", "televisor", "televisores", "Smart TV y televisores con el precio final en pesos.", ["soporte", "base", "control", "cable", "antena"]),
  topic("tecnologia", "audifonos", "audifonos", "audífonos", "Inalámbricos, con cancelación de ruido y más."),
  topic("tecnologia", "tablets", "tablet", "tablets", `Las de hasta ${TAX_RULES.mobileCapUvt} UVT (${formatCop(mobileCap())}) no pagan IVA.`, [...PHONE_ACCESSORIES, "teclado", "lapiz"]),
  topic("tecnologia", "smartwatch", "smartwatch", "smartwatch y relojes inteligentes", "Precio final en pesos con impuestos incluidos."),
  topic("tecnologia", "monitores", "monitor", "monitores", "Para trabajar y para jugar, con el IVA desglosado.", ["soporte", "base", "brazo", "cable"]),
  topic("tecnologia", "consolas", "consola", "consolas", "PlayStation, Xbox y Nintendo con el precio final en pesos.", ["forro", "funda", "estuche", "soporte", "base", "cargador", "protector"]),
  topic("ropa", "jeans", "jean", "jeans", "De las marcas colombianas, para mujer y hombre."),
  topic("ropa", "chaquetas", "chaqueta", "chaquetas", "Para mujer y hombre, ordenadas por descuento real."),
  topic("ropa", "vestidos", "vestido", "vestidos", "De las marcas colombianas, ordenados por descuento real."),
  topic("ropa", "tenis", "tenis", "tenis", "Para mujer, hombre y niños."),
  topic("ropa", "camisas", "camisa", "camisas", "De las marcas colombianas, ordenadas por descuento real."),
  topic("ropa", "buzos", "buzo", "buzos y sacos", "Para mujer y hombre."),
  topic("libros", "novelas", "novela", "novelas", "Los libros no pagan IVA en Colombia."),
  topic("libros", "infantiles", "infantil", "libros infantiles", "Los libros no pagan IVA en Colombia."),
  topic("libros", "manga", "manga", "manga", "Los libros no pagan IVA en Colombia."),
];

export function categoryPage(slug: string): CategoryPage | undefined {
  return CATEGORY_PAGES.find((c) => c.slug === slug);
}

export function topicPage(categorySlug: string, slug: string): TopicPage | undefined {
  return TOPIC_PAGES.find((t) => t.category === categorySlug && t.slug === slug);
}

export function topicsFor(category: Category): TopicPage[] {
  return TOPIC_PAGES.filter((t) => t.category === category);
}

/** Primera letra en mayúscula: "portátiles" → "Portátiles". Las marcas con mayúsculas ("iPhone") quedan igual. */
export function capitalize(s: string): string {
  return /\p{Lu}/u.test(s) ? s : s.charAt(0).toLocaleUpperCase("es-CO") + s.slice(1);
}

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Saca del tema los productos con una palabra excluida en el nombre (sin importar tildes ni plurales con -s/-es). */
export function inTopic(t: Pick<TopicPage, "exclude">, title: string): boolean {
  if (!t.exclude?.length) return true;
  const ex = new Set(t.exclude);
  return !words(title).some((w) => ex.has(w) || ex.has(w.replace(/es$/, "")) || ex.has(w.replace(/s$/, "")));
}

/** JSON-LD listo para meter en un `<script>`: sin `<` para que un título de tienda no cierre la etiqueta. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Lista de productos en JSON-LD (ItemList de Product con su Offer), con los mismos precios que muestra la página.
 * `base`: dominio público, para las URLs absolutas.
 */
export function dealsItemList(deals: Deal[], name: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: deals.length,
    itemListElement: deals.map((d, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: d.title,
        ...(d.image ? { image: d.image } : {}),
        ...(d.brand ? { brand: { "@type": "Brand", name: d.brand } } : {}),
        offers: {
          "@type": "Offer",
          url: d.url,
          price: d.price.total,
          priceCurrency: "COP",
          seller: { "@type": "Organization", name: d.storeName },
        },
      },
    })),
  };
}

/** Migas de pan en JSON-LD. `items`: [nombre, ruta] desde la portada. */
export function breadcrumbs(base: string, items: [string, string][]): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      ...(base ? { item: `${base}${path}` } : {}),
    })),
  };
}
