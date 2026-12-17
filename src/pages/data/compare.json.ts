import type { APIRoute } from "astro";
import { countries, indicators, latest } from "../../lib/data";

export const GET: APIRoute = () => {
  return new Response(JSON.stringify({ countries, indicators, latest }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
};
