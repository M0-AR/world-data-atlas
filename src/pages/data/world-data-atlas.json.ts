import type { APIRoute } from "astro";
import { countries, indicators, meta, observations } from "../../lib/data";

export const GET: APIRoute = () => {
  return new Response(JSON.stringify({ meta, countries, indicators, observations }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="world-data-atlas.json"',
      "Cache-Control": "public, max-age=3600"
    }
  });
};
