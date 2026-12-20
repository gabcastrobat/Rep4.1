import type { Metadata } from "next";
import { after } from "next/server";
import { notFound } from "next/navigation";
import { OffersPage } from "@/components/OffersPage";
import { rankDeals, searchDeals } from "@/lib/deals";
import { siteUrl } from "@/lib/email";
import { recordPrices, withInsights } from "@/lib/price-history";
import { OPEN_GRAPH, breadcrumbs, capitalize, categoryPage, dealsItemList, inTopic, topicPage, topicsFor } from "@/lib/seo";

// Cada tema es una búsqueda en vivo en todas las tiendas de la categoría: se arma la primera vez que alguien (o
// Google) la visita y se renueva cada 6 horas. Si una renovación falla, se sigue mostrando la versión anterior.
export const revalidate = 21600;

export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ categoria: string; tema: string }> };

async function resolve(params: Params["params"]) {
  const { categoria, tema } = await params;
  const category = categoryPage(categoria);
  const topic = topicPage(categoria, tema);
  return category && topic ? { category, topic } : null;
}

const titleOf = (name: string) => `Ofertas de ${name} hoy en Colombia`;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const r = await resolve(params);
  if (!r) return {};
  const path = `/ofertas/${r.category.slug}/${r.topic.slug}`;
  const title = `${titleOf(r.topic.name)}, con IVA incluido · pilas.`;
  return {
    title,
    description: r.topic.description,
    alternates: { canonical: path },
    openGraph: { title, description: r.topic.description, url: path, ...OPEN_GRAPH },
  };
}

export default async function TopicOffers({ params }: Params) {
  const r = await resolve(params);
  if (!r) notFound();
  const { category, topic } = r;

  // Si las tiendas fallan se lanza el error: en una renovación Next deja la página anterior en vez de una vacía.
  const result = await searchDeals(topic.query, topic.category);
  after(() => recordPrices(result.deals).catch(() => {}));
  const top = rankDeals(result.deals.filter((d) => inTopic(topic, d.title))).slice(0, 60);
  const { deals } = await withInsights({ ...result, deals: top });
  const crumbs: [string, string][] = [
    ["Inicio", "/"],
    ["Ofertas", "/ofertas"],
    [category.name, `/ofertas/${category.slug}`],
    [capitalize(topic.name), `/ofertas/${category.slug}/${topic.slug}`],
  ];

  return (
    <OffersPage
      crumbs={crumbs}
      h1={titleOf(topic.name)}
      intro={topic.description}
      category={topic.category}
      topics={topicsFor(topic.category)}
      activeTopic={topic.slug}
      deals={deals}
      fetchedAt={result.fetchedAt}
      moreHref={`/?${new URLSearchParams({ q: topic.query, cat: topic.category })}`}
      structuredData={[dealsItemList(deals, titleOf(topic.name)), breadcrumbs(siteUrl(), crumbs)]}
    />
  );
}
