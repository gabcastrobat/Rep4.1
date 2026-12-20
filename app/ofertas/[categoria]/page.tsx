import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OffersPage } from "@/components/OffersPage";
import { getDailyDeals } from "@/lib/deals";
import { siteUrl } from "@/lib/email";
import { withInsights } from "@/lib/price-history";
import { OPEN_GRAPH, breadcrumbs, CATEGORY_PAGES, categoryPage, dealsItemList, topicsFor } from "@/lib/seo";
import type { Deal } from "@/lib/types";

// Igual que la portada: sale de la vitrina diaria y el job de cada mañana la regenera.
export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return CATEGORY_PAGES.map((c) => ({ categoria: c.slug }));
}

type Params = { params: Promise<{ categoria: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const page = categoryPage((await params).categoria);
  if (!page) return {};
  const path = `/ofertas/${page.slug}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: path },
    openGraph: { title: page.title, description: page.description, url: path, ...OPEN_GRAPH },
  };
}

export default async function CategoryOffers({ params }: Params) {
  const page = categoryPage((await params).categoria);
  if (!page) notFound();

  let deals: Deal[] = [];
  let fetchedAt: string | undefined;
  let error: string | undefined;
  try {
    const daily = await getDailyDeals();
    fetchedAt = daily.fetchedAt;
    const mine = await withInsights({ ...daily, deals: daily.deals.filter((d) => d.category === page.category).slice(0, 60) });
    deals = mine.deals;
  } catch (e) {
    error = e instanceof Error ? e.message : "Error";
  }

  return (
    <OffersPage
      crumbs={[
        ["Inicio", "/"],
        ["Ofertas", "/ofertas"],
        [page.name, `/ofertas/${page.slug}`],
      ]}
      h1={page.h1}
      intro={page.description}
      category={page.category}
      topics={topicsFor(page.category)}
      deals={deals}
      fetchedAt={fetchedAt}
      error={error}
      moreHref={`/?cat=${page.category}`}
      structuredData={[
        dealsItemList(deals, page.h1),
        breadcrumbs(siteUrl(), [
          ["Inicio", "/"],
          ["Ofertas", "/ofertas"],
          [page.name, `/ofertas/${page.slug}`],
        ]),
      ]}
    />
  );
}
