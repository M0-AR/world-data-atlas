import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://world-data-atlas.pages.dev",
  output: "static",
  integrations: [sitemap()],
  build: {
    inlineStylesheets: "auto"
  }
});
