import type { APIRoute } from "astro";
import { categories, countries, indicators } from "../lib/data";
import { withBase } from "../lib/urls";

type SearchEntry = {
  title: string;
  subtitle: string;
  url: string;
  type: string;
  keywords?: string;
};

export const GET: APIRoute = () => {
  const entries: SearchEntry[] = [
    { title: "Home", subtitle: "World Data Atlas overview", url: withBase("/"), type: "Page", keywords: "start overview world" },
    { title: "Countries", subtitle: `All ${countries.length} country profiles`, url: withBase("/countries/"), type: "Page", keywords: "countries directory browse all" },
    { title: "Indicators", subtitle: `All ${indicators.length} indicators`, url: withBase("/indicators/"), type: "Page", keywords: "indicators catalogue themes browse all" },
    { title: "Compare countries", subtitle: "Side-by-side comparison tool", url: withBase("/compare/"), type: "Page", keywords: "compare versus difference side by side" },
    { title: "Sources & methods", subtitle: "Data source, calculations, license", url: withBase("/sources/"), type: "Page", keywords: "methodology source license attribution world bank wdi privacy" },
    { title: "Download data", subtitle: "JSON, CSV and data package", url: withBase("/downloads/"), type: "Page", keywords: "download csv json data export api datapackage" },
    { title: "Search", subtitle: "Search the atlas", url: withBase("/search/"), type: "Page", keywords: "search find" },
    ...categories.map(category => ({
      title: `${category.name} indicators`,
      subtitle: `Theme · ${category.count} indicators`,
      url: withBase(`/indicators/?category=${category.slug}`),
      type: "Theme",
      keywords: `${category.name} ${category.slug}`
    })),
    ...countries.map(country => ({
      title: country.name,
      subtitle: `${country.region} · ${country.income}`,
      url: withBase(`/countries/${country.slug}/`),
      type: "Country",
      keywords: `${country.code} ${country.region} ${country.income}`
    })),
    ...indicators.map(indicator => ({
      title: indicator.name,
      subtitle: `${indicator.category} · ${indicator.unit}`,
      url: withBase(`/indicators/${indicator.slug}/`),
      type: "Indicator",
      keywords: `${indicator.code} ${indicator.shortName} ${indicator.description}`
    }))
  ];

  return new Response(JSON.stringify(entries), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
};
