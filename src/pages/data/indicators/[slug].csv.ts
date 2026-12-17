import type { APIRoute } from "astro";
import { countryByCode, getSeries, indicators } from "../../../lib/data";
import type { Indicator } from "../../../lib/data";

const escapeCsv = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function getStaticPaths() {
  return indicators.map(indicator => ({ params: { slug: indicator.slug }, props: { indicator } }));
}

export const GET: APIRoute = ({ props }) => {
  const { indicator } = props as { indicator: Indicator };
  const header = [
    "indicator_code",
    "indicator_name",
    "unit",
    "country_code",
    "country_name",
    "country_slug",
    "year",
    "value"
  ];
  const lines: string[] = [header.join(",")];
  const sortedCodes = Array.from(countryByCode.keys()).sort((a, b) => {
    const countryA = countryByCode.get(a);
    const countryB = countryByCode.get(b);
    return (countryA?.name ?? a).localeCompare(countryB?.name ?? b);
  });
  for (const code of sortedCodes) {
    const country = countryByCode.get(code);
    if (!country) continue;
    for (const [year, value] of getSeries(indicator.code, code)) {
      lines.push([
        indicator.code,
        indicator.name,
        indicator.unit,
        country.code,
        country.name,
        country.slug,
        year,
        value
      ].map(escapeCsv).join(","));
    }
  }
  return new Response("\uFEFF" + lines.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${indicator.slug}.csv"`,
      "Cache-Control": "public, max-age=3600"
    }
  });
};
