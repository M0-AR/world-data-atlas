import fs from "node:fs";
import path from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { indicators as indicatorConfig } from "./indicators.mjs";

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW_DIR = path.join(ROOT, "data", "raw");
const DATA_DIR = path.join(ROOT, "src", "data");
const YEAR_START = 2014;
const YEAR_END = new Date().getUTCFullYear() + 1;
const CACHE_ONLY = process.argv.includes("--cache-only");

fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function readZip(file, pattern) {
  const text = execFileSync("unzip", ["-p", file, pattern], {
    maxBuffer: 128 * 1024 * 1024
  }).toString("utf8");
  return text.replace(/^\uFEFF/, "");
}

async function downloadIndicator(code) {
  const target = path.join(RAW_DIR, `${code}.zip`);
  if (fs.existsSync(target) && fs.statSync(target).size > 1000) {
    return { code, cached: true };
  }
  if (CACHE_ONLY) {
    throw new Error(`Missing cached file for ${code}. Run without --cache-only to download it.`);
  }
  const url = `https://api.worldbank.org/v2/en/indicator/${code}?downloadformat=csv`;
  const part = `${target}.part`;
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await execFileAsync("curl", [
        "-fL", "-sS", "--retry", "2", "--retry-delay", "2",
        "--max-time", "180", "-A", "world-data-atlas/0.1 (data pipeline)",
        "-o", part, url
      ], { timeout: 200000 });
      if (!fs.existsSync(part) || fs.statSync(part).size < 1000) {
        throw new Error("downloaded file was empty or too small");
      }
      fs.renameSync(part, target);
      return { code, cached: false };
    } catch (error) {
      lastError = error;
      try { fs.unlinkSync(part); } catch {}
      if (attempt < 4) await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
    }
  }
  throw new Error(`Could not download ${code}: ${lastError?.message ?? lastError}`);
}

function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function parseIndicatorFile(code) {
  const file = path.join(RAW_DIR, `${code}.zip`);
  const rows = parseCsv(readZip(file, "*API_*.csv"));
  const headerIndex = rows.findIndex(row => row[0] === "Country Name");
  if (headerIndex < 0) throw new Error(`No country header found in ${code}`);
  const header = rows[headerIndex];
  const years = header.slice(4).map(Number);
  const sourceUpdated = rows.find(row => row[0] === "Last Updated Date")?.[1] ?? null;
  const seriesByCountry = new Map();
  const latestByCountry = new Map();
  for (const cols of rows.slice(headerIndex + 1)) {
    const countryCode = cols[1];
    if (!countryCode) continue;
    const series = [];
    let latest = null;
    for (let j = 4; j < cols.length; j++) {
      const year = years[j - 4];
      if (!Number.isFinite(year)) continue;
      const raw = cols[j];
      if (raw === "" || raw == null) continue;
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      latest = [year, value];
      if (year >= YEAR_START && year <= YEAR_END) series.push([year, value]);
    }
    seriesByCountry.set(countryCode, series);
    latestByCountry.set(countryCode, latest);
  }
  return { seriesByCountry, latestByCountry, sourceUpdated };
}

function writeJson(file, value, pretty = true) {
  fs.writeFileSync(file, JSON.stringify(value, null, pretty ? 2 : 0) + "\n");
}

console.log(`Fetching ${indicatorConfig.length} World Bank indicators…`);
const downloadResults = [];
let cursor = 0;
async function worker() {
  while (true) {
    const index = cursor++;
    if (index >= indicatorConfig.length) return;
    const indicator = indicatorConfig[index];
    const result = await downloadIndicator(indicator.code);
    downloadResults.push(result);
    console.log(`${result.cached ? "cached" : "downloaded"} ${indicator.code}`);
  }
}
await Promise.all(Array.from({ length: 4 }, worker));

const populationZip = path.join(RAW_DIR, "SP.POP.TOTL.zip");
if (!fs.existsSync(populationZip)) throw new Error("Population indicator is required to read country metadata.");

const metadataRows = parseCsv(readZip(populationZip, "*Metadata_Country*.csv"));
const metadataHeader = metadataRows[0];
const countries = [];
const seenSlugs = new Map();
for (const cols of metadataRows.slice(1)) {
  if (!cols[0]) continue;
  const record = Object.fromEntries(metadataHeader.map((heading, index) => [heading, cols[index] ?? ""]));
  if (!record.Region) continue;
  let slug = slugify(record.TableName || record["Country Code"]);
  if (!slug) slug = record["Country Code"].toLowerCase();
  if (seenSlugs.has(slug)) slug = `${slug}-${record["Country Code"].toLowerCase()}`;
  seenSlugs.set(slug, record["Country Code"]);
  countries.push({
    code: record["Country Code"],
    name: record.TableName,
    slug,
    region: record.Region,
    income: record.IncomeGroup
  });
}
countries.sort((a, b) => a.name.localeCompare(b.name));
console.log(`Countries: ${countries.length}`);

const indicators = [];
const observations = {};
const latest = {};
const sourceDates = [];
let observationCount = 0;
for (const config of indicatorConfig) {
  const { seriesByCountry, latestByCountry, sourceUpdated } = parseIndicatorFile(config.code);
  if (sourceUpdated) sourceDates.push(sourceUpdated);
  const seriesForIndicator = {};
  const latestForIndicator = {};
  const latestYears = [];
  let coverage = 0;
  for (const country of countries) {
    const series = seriesByCountry.get(country.code) ?? [];
    seriesForIndicator[country.code] = series;
    const latestPoint = latestByCountry.get(country.code) ?? null;
    latestForIndicator[country.code] = latestPoint;
    observationCount += series.length;
    if (latestPoint) {
      coverage++;
      latestYears.push(latestPoint[0]);
    }
  }
  observations[config.code] = seriesForIndicator;
  latest[config.code] = latestForIndicator;
  indicators.push({
    ...config,
    source: "World Bank, World Development Indicators",
    sourceUrl: `https://data.worldbank.org/indicator/${config.code}`,
    sourceUpdated,
    coverage,
    coveragePct: Math.round((coverage / countries.length) * 1000) / 10,
    medianLatestYear: median(latestYears),
    maxYear: latestYears.length ? Math.max(...latestYears) : null
  });
  console.log(`${config.code.padEnd(24)} ${String(coverage).padStart(3)}/${countries.length} countries  latest median ${median(latestYears) ?? "—"}`);
}

const sourceUpdated = sourceDates.sort().at(-1) ?? null;
const meta = {
  title: "World Data Atlas",
  tagline: "A clear, local-first atlas of country data.",
  generatedAt: new Date().toISOString(),
  source: "World Bank, World Development Indicators",
  sourceUrl: "https://data.worldbank.org/",
  sourceUpdated,
  license: "World Bank Open Data, generally CC BY 4.0; some series have third-party terms.",
  licenseUrl: "https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets",
  yearStart: YEAR_START,
  yearEnd: YEAR_END,
  countryCount: countries.length,
  indicatorCount: indicators.length,
  observationCount,
  notes: "Values are shown as published by the World Bank. Missing values are not zero. Country coverage and data years differ by indicator. Charts use yearly series from 2014 onward; the latest available value may be older."
};

writeJson(path.join(DATA_DIR, "meta.json"), meta);
writeJson(path.join(DATA_DIR, "countries.json"), countries);
writeJson(path.join(DATA_DIR, "indicators.json"), indicators);
writeJson(path.join(DATA_DIR, "observations.json"), observations, false);
writeJson(path.join(DATA_DIR, "latest.json"), latest, false);

const datapackage = {
  name: "world-data-atlas",
  title: "World Data Atlas",
  description: "Country-level development indicators from the World Bank World Development Indicators, prepared for a static public data atlas.",
  version: "0.1.0",
  created: meta.generatedAt,
  sources: [{
    title: meta.source,
    path: meta.sourceUrl,
    description: `World Development Indicators, last updated ${sourceUpdated ?? "unknown"}.`
  }],
  licenses: [{ name: "CC-BY-4.0", path: "https://creativecommons.org/licenses/by/4.0/", title: "Creative Commons Attribution 4.0" }],
  resources: [
    {
      name: "world-data-atlas",
      path: "/data/world-data-atlas.json",
      profile: "data-resource",
      format: "json",
      mediatype: "application/json",
      description: "Countries, indicator metadata, and yearly observations in a single JSON document."
    },
    {
      name: "latest-values",
      path: "/data/latest.csv",
      profile: "tabular-data-resource",
      format: "csv",
      mediatype: "text/csv",
      description: "Most recent available value for every country and indicator, with its year."
    },
    {
      name: "compare-data",
      path: "/data/compare.json",
      profile: "data-resource",
      format: "json",
      mediatype: "application/json",
      description: "Country list, indicator metadata, and latest values arranged for side-by-side comparison."
    },
    ...indicators.map(indicator => ({
      name: `indicator-${indicator.slug}`,
      path: `/data/indicators/${indicator.slug}.csv`,
      profile: "tabular-data-resource",
      format: "csv",
      mediatype: "text/csv",
      description: `${indicator.name} (${indicator.unit}) — yearly values for ${indicator.coverage} countries.`
    }))
  ]
};
fs.mkdirSync(path.join(ROOT, "public", "data"), { recursive: true });
writeJson(path.join(ROOT, "public", "datapackage.json"), datapackage);

const datasetBytes = fs.statSync(path.join(DATA_DIR, "observations.json")).size;
console.log(`\nWrote ${countries.length} countries, ${indicators.length} indicators, ${observationCount.toLocaleString()} observations (${(datasetBytes / 1024 / 1024).toFixed(2)} MB series file).`);
console.log(`Source last updated: ${sourceUpdated ?? "unknown"}`);
console.log(`Output: ${DATA_DIR}`);
