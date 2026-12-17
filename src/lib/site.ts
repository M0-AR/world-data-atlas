const configuredSite = (import.meta.env.SITE ?? "https://world-data-atlas.pages.dev").replace(/\/+$/, "");
const base = import.meta.env.BASE_URL && import.meta.env.BASE_URL !== "/"
  ? import.meta.env.BASE_URL.replace(/\/+$/, "")
  : "";

export const site = {
  name: "World Data Atlas",
  shortName: "Atlas",
  description:
    "A clear, local-first atlas of population, health, economy, education, environment and connectivity data for 217 countries.",
  url: `${configuredSite}${base}`,
  author: "World Data Atlas contributors",
  githubUrl: "https://github.com/M0-AR/world-data-atlas",
  dataSource: "World Bank, World Development Indicators",
  dataSourceUrl: "https://data.worldbank.org/",
  license: "CC BY 4.0",
  licenseUrl: "https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets",
  analytics: false
};
