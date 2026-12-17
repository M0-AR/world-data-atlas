import type { APIRoute } from "astro";
import { countries, getLatest, indicators } from "../../lib/data";

const escapeCsv = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const GET: APIRoute = () => {
  const header = [
    "indicator_code",
    "indicator_slug",
    "indicator_name",
    "category",
    "unit",
    "country_code",
    "country_name",
    "country_slug",
    "region",
    "income",
    "year",
    "value"
  ];
  const lines: string[] = [header.join(",")];
  for (const indicator of indicators) {
    for (const country of countries) {
      const point = getLatest(indicator.code, country.code);
      if (!point) continue;
      lines.push([
        indicator.code,
        indicator.slug,
        indicator.name,
        indicator.category,
        indicator.unit,
        country.code,
        country.name,
        country.slug,
        country.region,
        country.income,
        point[0],
        point[1]
      ].map(escapeCsv).join(","));
    }
  }
  return new Response("\uFEFF" + lines.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="world-data-atlas-latest.csv"',
      "Cache-Control": "public, max-age=3600"
    }
  });
};
