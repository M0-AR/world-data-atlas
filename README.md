# World Data Atlas

A clear, static, local-first atlas of country data built from open World Bank World Development Indicators (WDI). It covers **217 economies**, **50 indicators**, and **109,615 yearly observations**, with no trackers, no paywall, and no client-side framework.

Target deployment: <https://world-data-atlas.pages.dev>

## What is included

- **Home** with featured indicators, regional population snapshot, a sourced India/China comparison, theme shortcuts, and a pauseable world population projection.
- **Country profiles** for all 217 economies: population, region, income group, latest headline values, and a full indicator snapshot.
- **Indicator pages** for all 50 indicators: definition, source, unit, latest world value, coverage, a full country ranking with inline SVG charts, and a data table.
- **Compare** any two countries side by side across all 50 indicators, with swap, deep links (`?a=&b=`), and CSV export.
- **Search** across countries, indicators, and themes from the header combobox or a dedicated search page.
- **Sources & methods**, **downloads** (JSON, CSV, per-indicator CSV, Frictionless `datapackage.json`), 404 page, sitemap, `robots.txt`, and CSP security headers.

Missing values are never treated as zero. Values are shown as published by the World Bank, including latest values older than the chart series window.

## Stack

- [Astro](https://astro.build/) 7 static output, TypeScript, plain CSS
- Small vanilla TypeScript for the header search combobox, mobile menu, compare tool, directory filters, and world clock
- Build-time SVG charts with accessible text summaries and data tables
- Playwright + axe-core for accessibility checks

Requires Node **22.23.4+** (tested on Node 24).

## Commands

```sh
npm install          # install dependencies
npm run dev          # local dev server
npm run build        # validate data, astro check, and build to dist/
npm run preview      # preview the production build
npm run data:validate
npm run data:fetch   # refresh World Bank data (downloads bulk CSV ZIPs)
npm run test:a11y    # axe-core WCAG 2.2 A/AA checks (starts preview if needed)
npm run test:interactions  # Playwright behavior checks (starts preview if needed)
```

The accessibility suite runs 26 axe checks across desktop and mobile viewports. The interaction suite covers search, directory filters, deep links, compare swap/CSV export, clock pause/resume, mobile navigation, endpoints, and 404 handling.

## Data pipeline

Source: [World Bank World Development Indicators](https://data.worldbank.org/) bulk downloads, plus country metadata from the population ZIP. WDI is published under CC BY 4.0 with exceptions documented by the World Bank; see the Sources page in the app.

1. `scripts/indicators.mjs` defines the curated 50-indicator set and metadata.
2. `scripts/fetch-world-bank.mjs` downloads the WDI bulk ZIPs with `curl`, extracts them into `data/raw/` (gitignored), parses the CSVs, and writes:
   - `src/data/meta.json`
   - `src/data/countries.json`
   - `src/data/indicators.json`
   - `src/data/observations.json` (yearly series from 2014 onward)
   - `src/data/latest.json` (latest available value per country/indicator, including years before 2014)
   - `public/datapackage.json`
3. `scripts/validate-data.mjs` checks counts, series integrity, latest values, and coverage bounds. It runs as part of `npm run build`.

Use `node scripts/fetch-world-bank.mjs --cache-only` to rebuild generated files from cached ZIPs in `data/raw/` without downloading.

Note: the World Bank bulk archive labels the CO₂ indicator file as an archived WDI database. Values are presented as published. The live World Bank API reports the CO₂ indicator as archived/deleted, so check the metadata link on the indicator page for current status.

Generated endpoints:

- `/data/world-data-atlas.json` — all countries, indicator metadata, and observations
- `/data/latest.csv` — latest available value per country and indicator
- `/data/compare.json` — data used by the compare tool
- `/data/indicators/<slug>.csv` — one CSV per indicator
- `/search-index.json` — static search index
- `/datapackage.json` — Frictionless package listing 53 resources

## Project layout

```text
src/
  components/   header, footer, cards, charts, directory, compare, clock
  data/         generated JSON data (committed)
  layouts/      BaseLayout with SEO, Open Graph, JSON-LD
  lib/          data helpers, number formatting, site config
  pages/        routes, data endpoints, robots.txt, sitemap
  scripts/      client-side search, menu, filters, compare, clock
  styles/       global CSS (light/dark, responsive, print)
public/         favicon, OG image, _headers, datapackage.json
scripts/        World Bank fetch + validation pipeline
tests/          Playwright accessibility and interaction suites
data/raw/       cached source ZIPs (gitignored)
```

## Deployment

The site is static output (`dist/`) and deploys to Cloudflare Pages:

- Framework preset: Astro (or none)
- Build command: `npm run build`
- Build output directory: `dist`
- Node version: 22.23.4 or newer

`public/_headers` ships CSP and security/cache headers for Cloudflare Pages. If you deploy to a different domain, update `site` in `astro.config.mjs` and `url` in `src/lib/site.ts`; the sitemap and `robots.txt` pick up the configured site URL automatically. Set `githubUrl` in `src/lib/site.ts` to show repository links.

## Data attribution

World Bank, World Development Indicators — <https://data.worldbank.org/>. Independent project; not affiliated with any data provider.
