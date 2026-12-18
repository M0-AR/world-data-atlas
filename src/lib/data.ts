import metaJson from "../data/meta.json";
import countriesJson from "../data/countries.json";
import indicatorsJson from "../data/indicators.json";
import observationsJson from "../data/observations.json";
import latestJson from "../data/latest.json";

export type Country = {
  code: string;
  name: string;
  slug: string;
  region: string;
  income: string;
};

export type Indicator = {
  code: string;
  slug: string;
  name: string;
  shortName: string;
  category: string;
  categorySlug: string;
  unit: string;
  decimals: number;
  description: string;
  featured?: boolean;
  aggregation?: "sum" | "weighted";
  source: string;
  sourceUrl: string;
  sourceUpdated: string | null;
  coverage: number;
  coveragePct: number;
  medianLatestYear: number | null;
  maxYear: number | null;
};

export type Point = [year: number, value: number];
export type Series = Point[];
export type Observations = Record<string, Record<string, Series>>;
export type Latest = Record<string, Record<string, Point | null>>;

export type Meta = {
  title: string;
  tagline: string;
  generatedAt: string;
  source: string;
  sourceUrl: string;
  sourceUpdated: string | null;
  license: string;
  licenseUrl: string;
  yearStart: number;
  yearEnd: number;
  countryCount: number;
  indicatorCount: number;
  observationCount: number;
  notes: string;
};

export const meta = metaJson as Meta;
export const countries = countriesJson as Country[];
export const indicators = indicatorsJson as Indicator[];
export const observations = observationsJson as unknown as Observations;
export const latest = latestJson as unknown as Latest;

export const countryByCode = new Map(countries.map(country => [country.code, country]));
export const countryBySlug = new Map(countries.map(country => [country.slug, country]));
export const indicatorByCode = new Map(indicators.map(indicator => [indicator.code, indicator]));
export const indicatorBySlug = new Map(indicators.map(indicator => [indicator.slug, indicator]));

export const categories = Array.from(
  new Map(indicators.map(indicator => [indicator.categorySlug, indicator.category])).entries()
).map(([slug, name]) => ({
  slug,
  name,
  count: indicators.filter(indicator => indicator.categorySlug === slug).length
}));

export function getCountryBySlug(slug: string) {
  return countryBySlug.get(slug);
}

export function getCountryByCode(code: string) {
  return countryByCode.get(code);
}

export function getIndicatorBySlug(slug: string) {
  return indicatorBySlug.get(slug);
}

export function getIndicatorByCode(code: string) {
  return indicatorByCode.get(code);
}

export function getLatestValueCount() {
  let count = 0;
  for (const byCountry of Object.values(latest)) {
    for (const point of Object.values(byCountry)) {
      if (point) count += 1;
    }
  }
  return count;
}

export function getLatest(code: string, countryCode: string): Point | null {
  return latest[code]?.[countryCode] ?? null;
}

export function getSeries(code: string, countryCode: string): Series {
  return observations[code]?.[countryCode] ?? [];
}

export function getSeriesValue(code: string, countryCode: string, year: number) {
  return getSeries(code, countryCode).find(point => point[0] === year)?.[1] ?? null;
}

export function getCountryIndicators(countryCode: string) {
  return indicators.map(indicator => ({
    indicator,
    point: getLatest(indicator.code, countryCode),
    series: getSeries(indicator.code, countryCode)
  }));
}

export function getCountryAvailability(countryCode: string) {
  return indicators.filter(indicator => getLatest(indicator.code, countryCode)).length;
}

export function getIndicatorValues(code: string) {
  return countries
    .map(country => ({ country, point: getLatest(code, country.code) }))
    .filter((row): row is { country: Country; point: Point } => Boolean(row.point));
}

export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function weightedAverage(rows: Array<{ value: number; weight: number | null }>) {
  const valid = rows.filter(row => Number.isFinite(row.value) && Number.isFinite(row.weight) && (row.weight ?? 0) > 0);
  if (!valid.length) return null;
  const weightTotal = valid.reduce((total, row) => total + (row.weight ?? 0), 0);
  return valid.reduce((total, row) => total + row.value * (row.weight ?? 0), 0) / weightTotal;
}

export type IndicatorStats = {
  count: number;
  median: number | null;
  min: number | null;
  max: number | null;
  sum: number | null;
  weighted: number | null;
  aggregate: number | null;
  aggregateLabel: string;
  medianYear: number | null;
  rows: Array<{ country: Country; point: Point }>;
};

export function getIndicatorStats(code: string): IndicatorStats {
  const indicator = getIndicatorByCode(code);
  const rows = getIndicatorValues(code);
  const values = rows.map(row => row.point[1]);
  const years = rows.map(row => row.point[0]);
  const sum = values.length ? values.reduce((total, value) => total + value, 0) : null;
  const weighted = weightedAverage(
    rows.map(row => ({
      value: row.point[1],
      weight: getLatest("SP.POP.TOTL", row.country.code)?.[1] ?? null
    }))
  );
  const aggregate = indicator?.aggregation === "sum" ? sum : indicator?.aggregation === "weighted" ? weighted : median(values);
  const aggregateLabel =
    indicator?.aggregation === "sum"
      ? "Sum of reporting countries"
      : indicator?.aggregation === "weighted"
        ? "Population-weighted average"
        : "Median of reporting countries";

  return {
    count: rows.length,
    median: median(values),
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
    sum,
    weighted,
    aggregate,
    aggregateLabel,
    medianYear: median(years),
    rows
  };
}

export function getIndicatorRanking(code: string) {
  return [...getIndicatorValues(code)]
    .sort((a, b) => b.point[1] - a.point[1] || a.country.name.localeCompare(b.country.name))
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

export function getWorldSeries(code: string): Series {
  const indicator = getIndicatorByCode(code);
  if (!indicator) return [];
  const points: Series = [];
  for (let year = meta.yearStart; year <= meta.yearEnd; year++) {
    const rows = countries
      .map(country => ({
        value: getSeriesValue(code, country.code, year),
        population: getSeriesValue("SP.POP.TOTL", country.code, year)
      }))
      .filter((row): row is { value: number; population: number | null } => row.value !== null);
    if (!rows.length) continue;
    let value: number | null;
    if (indicator.aggregation === "sum") {
      value = rows.reduce((total, row) => total + row.value, 0);
    } else if (indicator.aggregation === "weighted") {
      value = weightedAverage(rows.map(row => ({ value: row.value, weight: row.population })));
    } else {
      value = median(rows.map(row => row.value));
    }
    if (value !== null && Number.isFinite(value)) points.push([year, value]);
  }
  return points;
}

export type WorldStats = {
  population: Point | null;
  populationYear: number | null;
  gdp: Point | null;
  gdpYear: number | null;
  lifeExpectancy: Point | null;
  lifeExpectancyYear: number | null;
  internetUsers: Point | null;
  internetUsersYear: number | null;
  birthsPerYear: number | null;
  deathsPerYear: number | null;
  annualGrowthRate: number | null;
  countriesReporting: number;
};

export function getWorldStats(): WorldStats {
  const population = getIndicatorStats("SP.POP.TOTL").aggregate;
  const populationYear = getIndicatorStats("SP.POP.TOTL").medianYear;
  const gdp = getIndicatorStats("NY.GDP.MKTP.CD").aggregate;
  const gdpYear = getIndicatorStats("NY.GDP.MKTP.CD").medianYear;
  const lifeExpectancy = getIndicatorStats("SP.DYN.LE00.IN").aggregate;
  const lifeExpectancyYear = getIndicatorStats("SP.DYN.LE00.IN").medianYear;
  const internetUsers = getIndicatorStats("IT.NET.USER.ZS").aggregate;
  const internetUsersYear = getIndicatorStats("IT.NET.USER.ZS").medianYear;
  const birthRate = getIndicatorStats("SP.DYN.CBRT.IN").aggregate;
  const deathRate = getIndicatorStats("SP.DYN.CDRT.IN").aggregate;
  const growthRate = getIndicatorStats("SP.POP.GROW").aggregate;
  const birthsPerYear = population !== null && birthRate !== null ? (population * birthRate) / 1000 : null;
  const deathsPerYear = population !== null && deathRate !== null ? (population * deathRate) / 1000 : null;
  const netGrowthRate =
    population !== null && birthsPerYear !== null && deathsPerYear !== null ? ((birthsPerYear - deathsPerYear) / population) * 100 : null;

  return {
    population: population !== null ? ([populationYear ?? 0, population] as Point) : null,
    populationYear,
    gdp: gdp !== null ? ([gdpYear ?? 0, gdp] as Point) : null,
    gdpYear,
    lifeExpectancy: lifeExpectancy !== null ? ([lifeExpectancyYear ?? 0, lifeExpectancy] as Point) : null,
    lifeExpectancyYear,
    internetUsers: internetUsers !== null ? ([internetUsersYear ?? 0, internetUsers] as Point) : null,
    internetUsersYear,
    birthsPerYear,
    deathsPerYear,
    annualGrowthRate: netGrowthRate ?? growthRate,
    countriesReporting: countries.length
  };
}

export function getRegionStats() {
  const populationCode = "SP.POP.TOTL";
  const groups = new Map<string, { region: string; countries: number; population: number }>();
  for (const country of countries) {
    const current = groups.get(country.region) ?? { region: country.region, countries: 0, population: 0 };
    current.countries += 1;
    current.population += getLatest(populationCode, country.code)?.[1] ?? 0;
    groups.set(country.region, current);
  }
  const rows = [...groups.values()].sort((a, b) => b.population - a.population);
  const total = rows.reduce((sum, row) => sum + row.population, 0);
  return rows.map(row => ({ ...row, share: total ? (row.population / total) * 100 : 0 }));
}

export function getFeaturedIndicators() {
  return indicators.filter(indicator => indicator.featured);
}

export function getRelatedIndicators(indicator: Indicator, limit = 4) {
  return indicators
    .filter(candidate => candidate.code !== indicator.code && candidate.categorySlug === indicator.categorySlug)
    .slice(0, limit);
}

export function getDataYearsForCountry(countryCode: string) {
  const years = indicators
    .map(indicator => getLatest(indicator.code, countryCode)?.[0])
    .filter((year): year is number => typeof year === "number");
  if (!years.length) return { min: null, max: null };
  return { min: Math.min(...years), max: Math.max(...years) };
}
