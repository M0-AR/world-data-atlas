# World Data Atlas

**Live site:** <https://m0-ar.github.io/world-data-atlas/>  
**Interactive tour:** <https://m0-ar.github.io/world-data-atlas/preview.html>  
**Source:** <https://github.com/M0-AR/world-data-atlas>

A local-first, static atlas of country data built from the World Bank's World Development Indicators (WDI). It covers **217 economies**, **50 indicators**, **109,615 yearly observations** and **10,400 latest values**, with no trackers, no paywall and no client-side framework.

![World Data Atlas interactive tour](assets/demo/hero-tour.webp)

## Executive summary

World Data Atlas makes official development data usable in a meeting, a classroom or a newsroom. It replaces scattered spreadsheets and unexplained charts with sourced country profiles, indicator rankings, side-by-side comparisons, downloadable data and an interactive 3D layer that explains the habits behind honest numbers. Every value shows its unit, year and origin; missing data is never treated as zero. The same code powers the main site and a standalone interactive tour that lets a visitor click through the real product, complete an eight-step data-literacy mission and take a twelve-question Academy quiz. Built with Astro and plain browser JavaScript, it deploys as static files to GitHub Pages or Cloudflare Pages with a strict Content Security Policy and no third-party runtime requests. Site code is MIT licensed; World Bank data is generally CC BY 4.0 subject to the World Bank's terms.

**At a glance**

| | |
| --- | --- |
| Coverage | 217 economies, 50 indicators, yearly series from 2014 onward plus the latest available value per country and indicator |
| Data snapshot | World Bank WDI bulk downloads dated 2026-12-16, generated 2026-12-17 (committed in `src/data/` and `public/datapackage.json`) |
| Trust | Definitions, units, years, coverage, source links, method notes and the CO₂ archive caveat on the page where they apply |
| Interaction | Live counters, year-by-year bubble chart, 50-indicator board, population globe, live product tour, WebGL 3D explorer with keyboard controls, 3D mission game, Academy quiz, compare tool, search |
| Accessibility | WCAG 2.2 AA target, keyboard patterns, reduced-motion support, text fallback when WebGL is unavailable, axe-core checks on desktop and mobile |
| Runtime | Static files only, no servers, accounts, analytics, remote fonts or third-party scripts |
| Output | 275 static pages plus JSON, CSV, Frictionless `datapackage.json`, `search-index.json`, sitemap and `robots.txt` |

## Demos

### Interactive tour and 3D explorer

![Home page with the 3D indicator globe](assets/demo/home-globe.webp)

![Animated demo of the 3D globe](assets/demo/globe-demo.gif)

[Watch the 3D globe demo (MP4)](assets/demo/globe-demo.mp4) · [Open the live tour](https://m0-ar.github.io/world-data-atlas/preview.html)

### Data-literacy mission

![The 3D mission network after completion](assets/demo/mission-network.webp)

![Animated demo of the data-literacy mission](assets/demo/mission-demo.gif)

[Watch the mission demo (MP4)](assets/demo/mission-demo.mp4) · [Play the mission](https://m0-ar.github.io/world-data-atlas/preview.html#mission)

### Academy quiz

![The Atlas Academy quiz with answer feedback](assets/demo/academy.webp)

### Real product screens

| Country profile | Indicator ranking |
| --- | --- |
| ![Country profile screen](assets/demo/posters/country.webp) | ![Indicator ranking screen](assets/demo/posters/indicator.webp) |

| Compare tool | Search |
| --- | --- |
| ![Compare screen](assets/demo/posters/compare.webp) | ![Search screen](assets/demo/posters/search.webp) |

| Downloads | Home |
| --- | --- |
| ![Downloads screen](assets/demo/posters/downloads.webp) | ![Home screen](assets/demo/posters/home.webp) |

[Watch the full tour recording (MP4)](assets/demo/tour-demo.mp4)

## What is included

### Interactive tour (`preview.html`)

- A standalone page with a tab list of six real product screens: Home, Country profile, Indicator ranking, Compare, Search and Downloads.
- A browser-style frame that lazy-loads the actual page in an iframe for the active tab; only the selected screen is loaded.
- A poster and a “Launch interactive demo” fallback for every tab, an “Open full screen” link, a caption and an accessible tab list with arrow-key navigation.
- A 3D data-literacy mission and a twelve-question Academy quiz built into the same page.
- The tour uses relative URLs so it works from a domain root, a GitHub Pages subpath or a local file server after `npm run build`.

### Population globe on the home page

- A canvas globe at `#explore-world` shades all 217 countries by their latest World Bank population on a logarithmic scale; small economies and territories appear as dots, with labels for major countries.
- Drag to spin or tilt, zoom with the buttons, double-click, pinch or Ctrl/⌘-wheel, and reset to the starting view. Pause or play auto-rotation, which starts paused for reduced-motion visitors.
- Hovering on desktop shows a country's name, value and year; clicking opens its profile. On touch screens, the first tap selects a country and exposes an “open its data” link, the second tap opens the profile, and a selected country holds auto-rotation.
- Keyboard controls on the focused canvas: arrows rotate and tilt, `+`/`-` zoom, `Home` or `0` resets and `Escape` clears selection. A 217-row expandable data table mirrors every value, and remains available if the geometry fails to load.
- Geometry loads locally from `public/assets/world-population-geometry.json`, derived from Natural Earth public-domain outlines and keyed by World Bank economy codes. No map library or third-party request is used. The section sits before the existing 3D explorer.

### 3D explorer on the home page

- A WebGL globe with six featured indicators: population, life expectancy, GDP, CO₂ emissions per person, forest area and internet users.
- Nodes encode indicator values with readable labels, a legend, a caption with unit, year and source links, and a text-based fallback list.
- Keyboard controls, pause and play, reset view, zoom buttons and a skip-animation link.
- Respects `prefers-reduced-motion`: animation starts paused and the user chooses when to play.
- Loads a small dependency-free engine from `public/assets/atlas-3d.js`; if WebGL fails, the section stays usable as a readable data summary.

### Live counters, bubble chart and indicator board

- **Live counters (`#live`)**: eighteen cards estimate current flows and stocks from the latest published annual totals and population-weighted rates: births, deaths, net population, children, older people, people online, mobile and broadband connections, GDP, trade, health, education, agriculture, industry, services, foreign direct investment and a countdown to 8.3 billion people. “Today” counters run from local midnight, every card states its assumption and year, the section can be paused or resumed, and reduced-motion visitors start paused. CO₂ totals are omitted here because the archived series is not current.
- **Countries in motion (`#countries-in-motion`)**: an 11-year (2014–2024) bubble chart with GDP per capita on a logarithmic horizontal axis, life expectancy or fertility on the vertical axis, bubble size by population and color by region. It includes a year slider, manual play/pause animation, hover tooltip, region legend and counts that reflect only countries with all four series available. Plot points are decorative; exact values and keyboard-accessible country links live in the expandable data table.
- **Indicator board (`#indicator-board`)**: one row for each of the 50 indicators with the latest world summary, median year, population-weighted/median/sum method, and the highest and lowest reporting countries with values and years. Every row links to the indicator page, and the CO₂ archive caveat is repeated.

### 3D data-literacy mission

The mission turns eight core habits into a visual knowledge network. Each correct answer adds a concept node and connects it to one of six theme hubs (population, economy, health, education, environment, connectivity). Finishing all eight missions completes the constellation and adds cross-links between related concepts.

| Mission | Lesson |
| --- | --- |
| Total vs rate | A large total can hide a small per-person value; check the denominator. |
| Nominal vs per person | Currency totals are not comparable across countries of different sizes without dividing. |
| Latest year | The latest value may be older than the chart window; always read the year. |
| Missing is not zero | A dash means no published value, not a measured zero. |
| Correlation is not cause | Two series moving together do not prove one causes the other. |
| Aggregate method | A population-weighted average and a median country answer different questions. |
| Same year, same world | Comparing different years mixes real change with data revisions and coverage. |
| Cite your source | A number without its source, unit and year is not evidence. |

Progress is stored in the browser with `localStorage` under `wda-preview-mission-v1`; visitors can reload, pause the 3D scene, reset the view or restart the mission. Mission questions use facts from the bundled data with safe fallback constants. The mission remains playable without WebGL through the concept list and questions.

### Atlas Academy

- Twelve fixed questions in three levels of four: Foundations, Analysis and Strategy.
- Every answer explains why it is right or wrong, with a progress bar and a running score.
- Score titles: Curious beginner, Data-aware analyst, Evidence-led strategist (11/12) and Atlas-level data leader (12/12).
- Accessible fieldset and radio-group question flow, announcement of feedback and score, and a restart option.

### Country profiles

- One page for each of the 217 economies: population, region, income group, latest headline values and a full snapshot of all 50 indicators.
- Each value keeps its own latest year, unit and definition link; missing values stay blank.
- Country pages are linked from the directory, search, comparison tool and the 3D explorer.

### Indicator pages

- One page for each of the 50 indicators: definition, source, unit, latest world value, coverage, a ranked country table and inline SVG charts.
- World summaries distinguish population-weighted values from the median country.
- Data tables provide the full ranking as text for screen readers, copying and verification.
- Featured indicator IDs: `SP.POP.TOTL` population, `SP.DYN.LE00.IN` life-expectancy, `NY.GDP.MKTP.CD` gdp, `EN.ATM.CO2E.PC` co2-emissions-per-capita, `AG.LND.FRST.ZS` forest-area and `IT.NET.USER.ZS` internet-users.

### Compare tool

- Compare any two countries side by side across all 50 indicators.
- Swap countries, share deep links with `?a=&b=`, and export the comparison as CSV.
- Missing data is shown explicitly as missing rather than zero.

### Search

- Header combobox with keyboard navigation plus a dedicated search page.
- Searches countries, indicators and themes from the static `search-index.json` endpoint.
- Deep-linkable queries such as `search/?q=health`.

### Downloads and data package

- A downloads page linking every published format and explaining how to cite the data.
- Generated endpoints: `/data/world-data-atlas.json` (all countries, indicator metadata and observations), `/data/latest.csv`, `/data/compare.json`, `/data/indicators/<slug>.csv` (one per indicator), `/search-index.json` and `/datapackage.json` (53 Frictionless resources).
- Full snapshot from 2014 onward in the bulk files, with latest values that include older years where needed.

### Sources, methods and surrounding pages

- Sources & methods page with the WDI attribution, license link, snapshot date, indicator definitions and caveats.
- Country and indicator directories, finder-style navigation, 404 page, sitemap, `robots.txt` and security headers in `public/_headers`.
- A pauseable/resumable world clock on the home page, reduced-motion aware and keyboard accessible.

### Accessibility, performance and security

- Semantic landmarks, skip link, visible focus, keyboard navigation for tabs, menus, search, compare, quiz and the 3D views.
- Text alternatives and tables for charts and globe data; a working fallback when WebGL is unavailable or population-globe geometry fails to load.
- `prefers-reduced-motion` support across animations, both globes, the mission and the clock.
- Light and dark themes, responsive layout, print styles and high-contrast text.
- Static output with content-hashed assets, cache headers and a Content Security Policy in `public/_headers` for hosts that read that file, including Cloudflare Pages.
- No third-party runtime requests, cookies or tracking; the only browser storage is the optional mission progress key.

## Who it is for

| Audience | What they do | Where to start |
| --- | --- | --- |
| Business leaders and strategy teams | Prepare for a market meeting, sanity-check a country claim and bring sourced numbers into a decision without building a data pipeline. | [Interactive tour](https://m0-ar.github.io/world-data-atlas/preview.html), then Compare and Country profiles. |
| Researchers and analysts | Trace definitions, units, coverage and years; compare same-year values; download CSV/JSON and the Frictionless package. | Indicator pages, Sources & methods and Downloads. |
| Educators and students | Teach source evaluation, units, rates, aggregates and causal caution with a live static site and a short quiz. | 3D mission on the home page and in the tour, then Atlas Academy. |
| Journalists and policy teams | Verify a number, check whether it is a total or a rate, cite the exact year and share deep links. | Indicator rankings, country profiles and citations in the Downloads page. |
| Contributors and maintainers | Run the data pipeline, extend components and test accessibility and behavior before deployment. | [CONTRIBUTING.md](CONTRIBUTING.md) and the commands below. |

**Example workflows**

1. **Brief a market entry review in five minutes:** open the Country profile for the economy, read the population, income group and headline values with their years, open Compare against a regional peer, export CSV and cite the WDI source and snapshot date.
2. **Check an argument before repeating it:** open the indicator page, read the definition and unit, confirm whether the summary is population-weighted or median-based, check coverage and latest years, then inspect the ranking table behind the chart.
3. **Teach data literacy in one class:** start with the 3D mission on the home page or tour, discuss each habit as it appears in the network, then assign the Academy quiz and a two-country comparison.
4. **Publish a reproducible download:** open Downloads, take `datapackage.json`, the full JSON or per-indicator CSV, record the snapshot date and cite both the atlas and the World Bank WDI dataset.

## 🌱 Beginner guide — read this and you are a professional

If you have never worked with development data, start here. You do not need to know economics or statistics to read the atlas well. You only need to ask four questions about every number: **what is measured, in what unit, for which year and where did it come from?**

Let's work this out in a step-by-step way to be sure we have the right answer. We will use life expectancy in the United States and China as a running example, because it shows almost every trap a beginner can meet.

### 1. Read a country profile

Open the [country directory](https://m0-ar.github.io/world-data-atlas/countries/) and select **United States**.

- The header gives the region and income group. These are classifications, not judgements about the people there.
- Headline cards show values such as population, life expectancy and GDP. Each card tells you the **year** of that value. A country profile can show a 2023 value for one indicator and a 2021 value for another because agencies report on different schedules.
- A dash or blank is a **missing value**. It means no value was published. It does not mean zero and it does not mean the real value is zero.

### 2. Read an indicator page

Open the [Life expectancy indicator page](https://m0-ar.github.io/world-data-atlas/indicators/life-expectancy/).

- Read the definition first: life expectancy at birth is the average number of years a newborn would live if current age-specific death rates stayed the same.
- Read the unit: **years**. A life expectancy of 78 is not 78 percent and not 78 people.
- Read the world summary labels. A **population-weighted average** weights each country by its population, so large countries dominate. A **median country** is the middle country when all countries are sorted. They answer different questions and can disagree.
- Look at the ranking table below the chart. Tables make the values searchable, copyable and readable by screen readers.
- Check the coverage and the latest year. Some indicators cover fewer than 217 economies.

### 3. Compare two countries fairly

Open [Compare for United States and China](https://m0-ar.github.io/world-data-atlas/compare/?a=united-states&b=china).

- Compare **a total** with **a total**, or a **rate** with a **rate**. Total GDP depends on population size; GDP per person divides by population. Mixing the two misleads.
- Compare **the same year** where possible. A 2015 value for one country and a 2023 value for another shows change over time and differences in reporting, not just a country difference.
- Use **Swap** to change direction and **Export CSV** to keep a copy of the exact values you saw.
- Use the deep link (`?a=united-states&b=china`) in a report so a reader can reopen the same comparison.

### 4. Explore the 3D globe

On the [home page](https://m0-ar.github.io/world-data-atlas/) or in the [tour](https://m0-ar.github.io/world-data-atlas/preview.html), scroll to the 3D explorer.

- Drag to rotate, use the zoom buttons or the keyboard when the canvas is focused, and select a node or legend item to read its value, unit, year and source link.
- Press **Pause 3D** to stop motion. If your device or browser prefers reduced motion, the explorer starts paused; press **Play** only if you want movement.
- If WebGL is unavailable, the fallback list shows the same indicators as text. Nothing is lost.

### 5. Play the mission

Open the [mission](https://m0-ar.github.io/world-data-atlas/preview.html#mission) and answer the eight questions one at a time.

- A correct answer adds a concept node to the 3D knowledge network and connects it to a theme hub.
- Read the explanation even when you answer correctly. It is the actual lesson.
- Reload the page to confirm your progress is saved in this browser. Use **Restart mission** to clear it and try again.
- Pause or reset the 3D view at any time; the mission also works when the 3D view is unavailable.

### 6. Take the Academy quiz

Scroll to [Atlas Academy](https://m0-ar.github.io/world-data-atlas/preview.html#academy).

- Answer the twelve questions across Foundations, Analysis and Strategy.
- Every option has feedback. A wrong answer explains the right idea; it does not simply move on.
- Your title reflects the score: Curious beginner, Data-aware analyst, Evidence-led strategist at 11/12 or Atlas-level data leader at 12/12.

### 7. Download and cite the data

Open [Downloads](https://m0-ar.github.io/world-data-atlas/downloads/).

- Use JSON for applications, CSV for spreadsheets and per-indicator CSV for one series at a time.
- `datapackage.json` describes all 53 downloadable resources for tools that understand Frictionless Data.
- Cite both the atlas and the original data. Example:

> World Data Atlas (2026), based on World Bank World Development Indicators, snapshot dated 16 December 2026. https://m0-ar.github.io/world-data-atlas/

For academic work, include the World Bank WDI dataset directly and record the access or snapshot date. [CITATION.cff](CITATION.cff) has a machine-readable entry.

### What these numbers can and cannot tell you

- **It is a snapshot, not a live feed.** The committed data comes from bulk downloads dated 2026-12-16. Countries revise values, so a newer WDI release may differ.
- **Coverage is uneven.** Not every indicator covers every economy or every year. A missing value is not zero.
- **The latest year varies.** 174 of the 10,400 latest values are older than 2014. The series files cover 2014 onward; the latest values include earlier years when no newer value exists.
- **Methods matter.** Aggregates can be population-weighted or unweighted; medians and averages answer different questions.
- **Correlation is not causation.** Two indicators moving together may share a cause, may be reversed in direction or may be unrelated.
- **CO₂ values have a caveat.** The World Bank bulk archive labels the CO₂ per person file as archived WDI data. Values are shown as published, and the indicator page links the metadata; the live World Bank API currently marks that series as archived or deleted.
- **Definitions change.** Read the definition and source note on each indicator page before comparing across time.

### Glossary

| Term | Plain meaning |
| --- | --- |
| Economy | A country or territory with its own reported data. The atlas uses “economies” to match WDI coverage. |
| Indicator | One measured concept, such as population or life expectancy, identified by a WDI code. |
| Observation | One value for one economy, one indicator and one year. |
| Latest value | The most recent published value for an economy and indicator; its year can be old. |
| Unit | What the number counts: people, years, US dollars, metric tons per person, percent, square kilometres or a score. |
| Per capita / per person | A total divided by population, making economies of different sizes more comparable. |
| Aggregate | A summary across economies, such as a regional average or world total. |
| Population-weighted average | A summary where each economy's value is weighted by its population. |
| Median country | The middle economy when all economies are sorted by the indicator. |
| Missing value | No published value. Shown as blank or dash, never as zero. |
| Snapshot | A fixed copy of data downloaded on a stated date. |
| WDI | World Development Indicators, the World Bank's open country data collection. |
| CC BY 4.0 | The Creative Commons attribution license generally used for WDI data, subject to World Bank terms and documented exceptions. |
| Frictionless `datapackage.json` | A JSON file that describes a dataset's resources, fields and types. |

If you can walk someone through those seven steps and explain the limits, you are reading development data responsibly. You will know more than most interview candidates.

## Data and provenance

- **Source:** [World Bank World Development Indicators](https://data.worldbank.org/) bulk downloads, plus country metadata from the population archive. The committed snapshot uses WDI bulk files dated 2026-12-16 and was generated on 2026-12-17.
- **Coverage:** 217 economies, 50 curated indicators, 109,615 yearly observations from 2014 onward in the series files, and 10,400 latest values. 174 of the latest values are older than 2014.
- **No silent zeros:** missing values stay missing everywhere: pages, charts, comparisons, CSV and JSON.
- **Units and years:** each observation keeps its year; each indicator keeps its definition, unit, source link and coverage.
- **Methods:** crude birth and death rates are population-weighted before annual totals are calculated; world summaries separate population-weighted averages from medians; country rankings include the underlying table.
- **CO₂ caveat:** the WDI bulk archive labels the CO₂ per person series as archived WDI data. The atlas shows the published values and links the metadata; the live World Bank API currently marks the series as archived or deleted.
- **License:** WDI data is generally published under CC BY 4.0 with exceptions documented by the World Bank. See the [World Bank terms of use for datasets](https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets) and the Sources page inside the app.

### Data pipeline

1. `scripts/indicators.mjs` defines the curated 50-indicator set and metadata.
2. `scripts/fetch-world-bank.mjs` downloads the WDI bulk ZIPs with `curl`, extracts them into `data/raw/` (gitignored), parses the CSVs and writes:
   - `src/data/meta.json`
   - `src/data/countries.json`
   - `src/data/indicators.json`
   - `src/data/observations.json` (yearly series from 2014 onward)
   - `src/data/latest.json` (latest available value per country and indicator, including years before 2014)
   - `public/datapackage.json`
3. `scripts/validate-data.mjs` checks counts, series integrity, latest values and coverage bounds. It runs as part of `npm run build`.

Use `node scripts/fetch-world-bank.mjs --cache-only` to rebuild generated files from cached ZIPs in `data/raw/` without downloading.

### Endpoints

| Endpoint | Contents |
| --- | --- |
| `/data/world-data-atlas.json` | All countries, indicator metadata and observations |
| `/data/latest.csv` | Latest available value per country and indicator |
| `/data/compare.json` | Data used by the compare tool and mission facts |
| `/data/indicators/<slug>.csv` | One CSV per indicator |
| `/search-index.json` | Static search index for countries, indicators and themes |
| `/datapackage.json` | Frictionless package listing 53 resources |
| `/sitemap-index.xml` | Base-path-aware XML sitemap |
| `/robots.txt` | Crawler rules and sitemap location |

## Architecture

World Data Atlas is a static Astro 7 project with TypeScript, plain CSS and small vanilla TypeScript modules. The 3D engine is dependency-free browser JavaScript using WebGL. There is no server, database, client-side framework, remote font or third-party runtime script.

```text
WDI bulk ZIPs
  → scripts/fetch-world-bank.mjs
  → committed JSON snapshots in src/data/
  → Astro pages, components and generated endpoints
  → dist/ static output
       + preview.html and assets/ copied by scripts/postbuild.mjs
       + .nojekyll for GitHub Pages
       + committed docs/ copy published by GitHub Pages
```

- **Pages and components:** `src/pages/` defines every route; `src/components/` holds the header, footer, cards, charts, directory, compare tool, world clock, `LiveCounters.astro`, `BubbleChart.astro`, `IndicatorBoard.astro`, `PopulationGlobe.astro` and `Globe3D.astro`.
- **Static endpoints:** `src/pages/data/*.ts` and `src/pages/search-index.json.ts` emit data during build.
- **Base-path support:** `src/lib/urls.ts` exposes `BASE_PATH` and `withBase()`; `astro.config.mjs` reads `SITE_URL` and `BASE_PATH`. Internal links, assets, data fetches, canonical URLs, favicon, `robots.txt`, sitemap and preview iframe URLs respect the configured base.
- **3D engine:** `public/assets/atlas-3d.js` exposes `window.Atlas3D.createGlobe(canvas, options)` with node/link rendering, labels, selection, zoom, pause, reset, reduced-motion handling, a text fallback and debug state. `assets/atlas-3d.js` is the matching copy used by the standalone preview; keep both files identical.
- **Main-site controller:** `src/scripts/globe.ts` loads the engine, maps the six featured indicators to nodes, manages legend/caption/controls and handles fallback. `src/components/PopulationGlobe.astro` renders the population section and its 217-row table, while `src/scripts/population-globe.ts` draws the Natural Earth geometry from `public/assets/world-population-geometry.json` on canvas.
- **Home data panels:** `src/lib/dashboard.ts` computes the world snapshot and matched-year totals for the live counters and indicator board; `src/scripts/live-counters.ts` and `src/scripts/bubble-chart.ts` drive the two interactive home sections.
- **Interactive tour:** root `preview.html` is a standalone page with relative URLs in `assets/preview.css`, `assets/preview.js`, `assets/atlas-3d.js` and `assets/demo/`. `scripts/postbuild.mjs` copies `preview.html` and `assets/` into `dist/`, so the tour is served by the same static host.
- **Preview tabs:** `assets/preview.js` lazy-loads each tab's real page into an iframe, resets the iframe when switching tabs, and keeps an accessible tab list, poster fallback, overlay, and full-screen link.
- **Mission and Academy:** `assets/preview.js` contains the mission state machine, concept network, localStorage persistence, quiz scoring and announcements. Facts are fetched from `data/compare.json` with fallback constants.
- **Security and caching:** `public/_headers` defines CSP, frame, referrer, permissions, HSTS and cache headers for hosts that support this file, such as Cloudflare Pages.
- **SEO:** `src/layouts/BaseLayout.astro` emits canonical links, Open Graph/Twitter metadata and JSON-LD; `@astrojs/sitemap` generates the sitemap.
- **Slug conventions:** countries use lowercase kebab-case names such as `united-states`; indicators use slugified names such as `life-expectancy` and `co2-emissions-per-capita`.

## Project layout

```text
.github/        CI and GitHub Pages workflows, issue and PR templates
assets/         preview HTML assets, synced 3D engine, demo posters, GIFs and MP4s
docs/           published GitHub Pages build (generated from dist/ with base path)
preview.html    standalone interactive tour, copied into dist/ by postbuild
src/
  components/   header, footer, cards, charts, directory, compare, clock, live counters, bubble chart, indicator board, PopulationGlobe, Globe3D
  data/         generated JSON data (committed)
  layouts/      BaseLayout with SEO, Open Graph, JSON-LD
  lib/          data helpers, dashboard summaries, number formatting, site config, URL/base helpers
  pages/        routes, data endpoints, robots.txt, sitemap sources
  scripts/      client-side search, menu, filters, compare, clock, population globe, home globe, live counters, bubble chart
  styles/       global CSS (light/dark, responsive, print)
public/         favicon, OG image, _headers, datapackage.json, assets/atlas-3d.js, assets/world-population-geometry.json
scripts/        World Bank fetch, validation, indicator metadata, postbuild
tests/          Playwright accessibility, interaction and preview suites
data/raw/       cached source ZIPs (gitignored)
```

## Getting started

Requires Node **22.23.4+** (tested on Node 24).

```sh
npm install                 # install dependencies
npm run dev                 # local development server
npm run build               # validate data, astro check, build to dist/, run postbuild
npm run preview             # preview the production build
npm run data:validate       # check counts and series integrity
npm run data:fetch          # refresh WDI bulk data (downloads ZIPs with curl)
npm run test:a11y           # axe-core WCAG 2.2 A/AA checks (starts preview if needed)
npm run test:interactions   # Playwright behavior checks (starts preview if needed)
npm run test:preview        # 35 checks for the interactive tour, mission and Academy
```

### Building for a subpath

GitHub Pages serves this repository under `/world-data-atlas/`. Build with the site URL and base path set:

```sh
SITE_URL=https://m0-ar.github.io BASE_PATH=/world-data-atlas/ npm run build
```

`npm run test:preview` honors `BASE_PATH` and `PREVIEW_BASE_URL`. To test a base-path build locally:

```sh
BASE_PATH=/world-data-atlas npm run test:preview
```

`tests/a11y.mjs` and `tests/interactions.mjs` assume the default root build (`npm run build` without `BASE_PATH`) and start `astro preview` on `http://127.0.0.1:4321` when needed. If a preview server is already running, the suites reuse it, so stop any base-path preview before running the root suites.

## Testing

- **`tests/a11y.mjs`** runs axe-core with WCAG 2.2 A/AA tags across desktop and mobile viewports on the main pages, interactive states such as open search, mobile menu, the open bubble data table and the open population data table, and the interactive tour. It also checks that the tour and rendered states introduce no new violations.
- **`tests/interactions.mjs`** covers header search, directory filters, compare deep links, swap and CSV export, world clock pause/resume and card-width fit, live counter pause and resume, bubble chart year/metric/play/table/navigation behavior, the 50-row indicator board, population globe load/rotation/zoom/reset/hover/click/keyboard/touch/table behavior, reduced-motion startup, mobile navigation and overflow, generated endpoints, `robots.txt`, security headers and 404 handling.
- **`tests/preview.mjs`** executes 35 checks against the tour and base path: tab switching and lazy iframe loading, poster fallback, mission progress, score, persistence, reload restore, restart, pause/reset controls, quiz feedback, scoring titles, restart, reduced motion, mobile layout, WebGL fallback and axe checks. It runs Chromium and can disable WebGL for the fallback checks.
- **CI:** `.github/workflows/ci.yml` installs dependencies and Chromium, builds, and runs all three suites on pushes to `main` and on pull requests.

Run `npm run build` before the browser suites so `dist/` contains the latest preview assets and demo media.

## Deployment

### GitHub Pages (primary)

This repository publishes the built site from the committed `docs/` directory on `main` (**Settings → Pages → Source: Deploy from a branch → `main`, `/docs`**). To refresh the published copy after a change:

```sh
SITE_URL=https://m0-ar.github.io BASE_PATH=/world-data-atlas/ npm run build
rm -rf docs && cp -a dist docs
git add docs && git commit -m "Publish built site from docs" && git push
```

`scripts/postbuild.mjs` writes `.nojekyll` and copies `preview.html` and `assets/` into `dist/`, so the tour, its iframes and demo media work under the subpath.

Live URLs:

- Site: <https://m0-ar.github.io/world-data-atlas/>
- Interactive tour: <https://m0-ar.github.io/world-data-atlas/preview.html>

`.github/workflows/pages.yml` is also included. Where GitHub Actions is available on the account, switch **Settings → Pages → Source** to **GitHub Actions** to build and deploy `dist/` on each push instead of committing `docs/`; use one publishing path at a time so the branch copy and Actions deployment do not compete.

### Cloudflare Pages (continued readiness)

The static output also deploys to Cloudflare Pages at the production target <https://world-data-atlas.pages.dev>:

- Framework preset: Astro (or none)
- Build command: `npm run build`
- Build output directory: `dist`
- Node version: 22.23.4 or newer
- Environment variables: leave `SITE_URL` and `BASE_PATH` unset for the default root deployment, or set `SITE_URL=https://your-domain.example` and `BASE_PATH=/` for a custom domain. For a subpath deployment, set both and rebuild.

`public/_headers` ships the CSP and security/cache headers on Cloudflare Pages. GitHub Pages does not read `_headers`; the site still ships without third-party scripts and uses relative URLs and the configured base path.

## Contributing, security and conduct

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, data update rules, accessibility expectations and the pull request checklist.
- Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/M0-AR/world-data-atlas/security/advisories/new); see [SECURITY.md](SECURITY.md).
- Participation is governed by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) (Contributor Covenant 2.1).
- Use the issue templates for bug reports, data issues and feature requests, and the pull request template for verification notes.

## License and citation

- **Code and original content:** MIT License. See [LICENSE](LICENSE). Copyright (c) 2026 World Data Atlas contributors.
- **Data:** World Bank World Development Indicators, generally CC BY 4.0 with documented exceptions and third-party terms. Values are presented as published by the World Bank. See the [World Bank terms of use for datasets](https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets) and the Sources page in the app.
- **Independent project:** World Data Atlas is not affiliated with, endorsed by or sponsored by the World Bank or any data provider.

Machine-readable citation metadata is in [CITATION.cff](CITATION.cff). Suggested citation:

> World Data Atlas contributors (2026). *World Data Atlas* (Version 0.1.0) [Computer software]. MIT License. https://github.com/M0-AR/world-data-atlas

When using the numbers in research or reporting, cite the underlying dataset as well:

> World Bank. *World Development Indicators*. https://data.worldbank.org/ (snapshot accessed 2026-12-16).

## Acknowledgements

Built with [Astro](https://astro.build/), tested with [Playwright](https://playwright.dev/) and [axe-core](https://github.com/dequelabs/axe-core). Data courtesy of the World Bank's World Development Indicators. Demo media was recorded from the live static site.
