import type { APIRoute } from "astro";
import { withBase } from "../lib/urls";

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL("https://world-data-atlas.pages.dev");
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${new URL(withBase("/sitemap-index.xml"), origin).href}\n`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
