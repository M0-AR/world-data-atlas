import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "src", "data");
const readJson = async name => JSON.parse(await readFile(path.join(dataDir, name), "utf8"));

const [meta, countries, indicators, latest, observations] = await Promise.all([
  readJson("meta.json"),
  readJson("countries.json"),
  readJson("indicators.json"),
  readJson("latest.json"),
  readJson("observations.json")
]);

const errors = [];
const fail = message => errors.push(message);
const isFiniteNumber = value => typeof value === "number" && Number.isFinite(value);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

if (!meta || typeof meta !== "object") fail("meta.json is missing or not an object");
if (!Array.isArray(countries)) fail("countries.json is not an array");
if (!Array.isArray(indicators)) fail("indicators.json is not an array");
if (!latest || typeof latest !== "object") fail("latest.json is not an object");
if (!observations || typeof observations !== "object") fail("observations.json is not an object");
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

if (meta.countryCount !== countries.length) fail(`meta.countryCount ${meta.countryCount} != countries ${countries.length}`);
if (meta.indicatorCount !== indicators.length) fail(`meta.indicatorCount ${meta.indicatorCount} != indicators ${indicators.length}`);
if (countries.length !== 217) fail(`expected 217 countries, found ${countries.length}`);
if (indicators.length !== 50) fail(`expected 50 indicators, found ${indicators.length}`);
if (!Number.isInteger(meta.yearStart) || meta.yearStart < 1990) fail("meta.yearStart is invalid");
if (!Number.isInteger(meta.yearEnd) || meta.yearEnd < meta.yearStart) fail("meta.yearEnd is invalid");
if (Number.isNaN(Date.parse(meta.generatedAt))) fail("meta.generatedAt is not a valid date");
if (meta.sourceUpdated && Number.isNaN(Date.parse(meta.sourceUpdated))) fail("meta.sourceUpdated is not a valid date");

const countryCodes = new Set();
const countrySlugs = new Set();
for (const country of countries) {
  if (typeof country.code !== "string" || country.code.length !== 3) fail(`country code invalid: ${JSON.stringify(country.code)}`);
  if (typeof country.name !== "string" || !country.name.trim()) fail(`country name missing for ${country.code}`);
  if (typeof country.slug !== "string" || !slugPattern.test(country.slug)) fail(`country slug invalid for ${country.code}: ${country.slug}`);
  if (typeof country.region !== "string" || !country.region.trim()) fail(`country region missing for ${country.code}`);
  if (typeof country.income !== "string" || !country.income.trim()) fail(`country income missing for ${country.code}`);
  if (countryCodes.has(country.code)) fail(`duplicate country code ${country.code}`);
  if (countrySlugs.has(country.slug)) fail(`duplicate country slug ${country.slug}`);
  countryCodes.add(country.code);
  countrySlugs.add(country.slug);
}

const indicatorCodes = new Set();
const indicatorSlugs = new Set();
const expectedCoverage = new Map();
const yearStart = meta.yearStart;
const maxYear = new Date().getFullYear() + 1;

for (const indicator of indicators) {
  for (const key of ["code", "slug", "name", "shortName", "category", "categorySlug", "unit", "description", "source", "sourceUrl"]) {
    if (typeof indicator[key] !== "string" || !indicator[key].trim()) fail(`indicator ${indicator.code ?? "?"} has invalid ${key}`);
  }
  if (!slugPattern.test(indicator.slug ?? "")) fail(`indicator slug invalid: ${indicator.code} -> ${indicator.slug}`);
  if (!slugPattern.test(indicator.categorySlug ?? "")) fail(`indicator categorySlug invalid: ${indicator.code} -> ${indicator.categorySlug}`);
  if (!indicator.sourceUrl?.startsWith("https://")) fail(`indicator sourceUrl is not https: ${indicator.code}`);
  if (!Number.isInteger(indicator.decimals) || indicator.decimals < 0 || indicator.decimals > 4) fail(`indicator decimals invalid: ${indicator.code}`);
  if (indicatorCodes.has(indicator.code)) fail(`duplicate indicator code ${indicator.code}`);
  if (indicatorSlugs.has(indicator.slug)) fail(`duplicate indicator slug ${indicator.slug}`);
  indicatorCodes.add(indicator.code);
  indicatorSlugs.add(indicator.slug);
  if (indicator.aggregation && !["sum", "weighted"].includes(indicator.aggregation)) fail(`indicator aggregation invalid: ${indicator.code}`);
}

for (const code of Object.keys(latest)) {
  if (!indicatorCodes.has(code)) fail(`latest.json has unknown indicator ${code}`);
}
for (const code of Object.keys(observations)) {
  if (!indicatorCodes.has(code)) fail(`observations.json has unknown indicator ${code}`);
}

let observationCount = 0;
let latestValueCount = 0;
let latestOlderThanStart = 0;
let maxObservationYear = 0;

for (const indicator of indicators) {
  const code = indicator.code;
  const latestByCountry = latest[code] ?? {};
  const seriesByCountry = observations[code] ?? {};
  let coverage = 0;
  let latestYearSum = 0;

  for (const countryCode of Object.keys(latestByCountry)) {
    if (!countryCodes.has(countryCode)) fail(`latest.json ${code} has unknown country ${countryCode}`);
  }
  for (const countryCode of Object.keys(seriesByCountry)) {
    if (!countryCodes.has(countryCode)) fail(`observations.json ${code} has unknown country ${countryCode}`);
  }

  for (const country of countries) {
    const code3 = country.code;
    const point = latestByCountry[code3] ?? null;
    const series = seriesByCountry[code3] ?? [];
    if (!Array.isArray(series)) {
      fail(`${code}/${code3}: series is not an array`);
      continue;
    }
    let previousYear = -Infinity;
    for (const entry of series) {
      if (!Array.isArray(entry) || entry.length !== 2) {
        fail(`${code}/${code3}: malformed observation ${JSON.stringify(entry)}`);
        continue;
      }
      const [year, value] = entry;
      if (!Number.isInteger(year) || year < yearStart || year > maxYear) fail(`${code}/${code3}: observation year out of range: ${year}`);
      if (year <= previousYear) fail(`${code}/${code3}: years are not strictly ascending at ${year}`);
      if (!isFiniteNumber(value)) fail(`${code}/${code3}/${year}: value is not finite`);
      previousYear = year;
      maxObservationYear = Math.max(maxObservationYear, year);
    }
    observationCount += series.length;

    if (point !== null) {
      if (!Array.isArray(point) || point.length !== 2 || !Number.isInteger(point[0]) || !isFiniteNumber(point[1])) {
        fail(`${code}/${code3}: latest point is malformed: ${JSON.stringify(point)}`);
      } else {
        coverage += 1;
        latestValueCount += 1;
        latestYearSum += point[0];
        if (point[0] > maxYear || point[0] < 1960) fail(`${code}/${code3}: latest year out of range: ${point[0]}`);
        if (series.length === 0) {
          if (point[0] >= yearStart) fail(`${code}/${code3}: latest point ${point[0]} is in series range but series is empty`);
          else latestOlderThanStart += 1;
        } else {
          const last = series[series.length - 1];
          if (last[0] !== point[0] || last[1] !== point[1]) {
            fail(`${code}/${code3}: latest ${JSON.stringify(point)} does not match last series point ${JSON.stringify(last)}`);
          }
        }
      }
    } else if (series.length > 0) {
      fail(`${code}/${code3}: series exists but latest value is null`);
    }
  }

  expectedCoverage.set(code, coverage);
  if (coverage !== indicator.coverage) fail(`${code}: coverage ${indicator.coverage} != counted ${coverage}`);
  const pct = Math.round((coverage / countries.length) * 1000) / 10;
  if (Math.abs(pct - indicator.coveragePct) > 0.11) fail(`${code}: coveragePct ${indicator.coveragePct} != computed ${pct}`);
  if (pct < 80) fail(`${code}: coverage ${pct}% is below the 80% minimum`);
  const latestYears = countries
    .map(country => latestByCountry[country.code]?.[0])
    .filter(Number.isInteger)
    .sort((a, b) => a - b);
  const medianYear = latestYears.length ? latestYears[Math.floor(latestYears.length / 2)] : null;
  if (indicator.medianLatestYear !== medianYear) fail(`${code}: medianLatestYear ${indicator.medianLatestYear} != ${medianYear}`);
  if (indicator.maxYear !== (latestYears.length ? latestYears[latestYears.length - 1] : null)) {
    fail(`${code}: maxYear ${indicator.maxYear} != ${latestYears.at(-1) ?? null}`);
  }
  if (indicator.coverage === 0) fail(`${code}: no latest values`);
}

if (meta.observationCount !== observationCount) fail(`meta.observationCount ${meta.observationCount} != ${observationCount}`);
if (observationCount === 0) fail("no observations found");

if (errors.length) {
  console.error(`Data validation failed with ${errors.length} error(s):`);
  for (const error of errors.slice(0, 40)) console.error(`  - ${error}`);
  if (errors.length > 40) console.error(`  … and ${errors.length - 40} more`);
  process.exit(1);
}

const coverageValues = [...expectedCoverage.values()].map(count => (count / countries.length) * 100);
console.log("Data validation passed.");
console.log(`  Countries: ${countries.length}`);
console.log(`  Indicators: ${indicators.length}`);
console.log(`  Yearly observations: ${observationCount} (through ${maxObservationYear})`);
console.log(`  Latest values: ${latestValueCount} (${latestValueCount - latestOlderThanStart} in ${yearStart}+ series, ${latestOlderThanStart} older)`);
console.log(`  Country coverage: ${Math.min(...coverageValues).toFixed(1)}%–${Math.max(...coverageValues).toFixed(1)}%`);
