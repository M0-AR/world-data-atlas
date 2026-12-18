import {
  countries,
  getIndicatorStats,
  getIndicatorValues,
  indicators,
  median,
  observations
} from "./data";
import type { Indicator, IndicatorStats } from "./data";

export type Figure = {
  value: number | null;
  year: number | null;
  count: number;
};

export type MatchedTotal = {
  total: number | null;
  count: number;
  year: number | null;
  minYear: number | null;
  maxYear: number | null;
};

const statsCache = new Map<string, IndicatorStats>();

export function statFor(code: string): IndicatorStats {
  let stats = statsCache.get(code);
  if (!stats) {
    stats = getIndicatorStats(code);
    statsCache.set(code, stats);
  }
  return stats;
}

/**
 * Total of a World Bank share series (% of GDP) multiplied by GDP for the
 * latest year where both values exist for a country. This keeps the share
 * and the GDP base in the same year instead of mixing vintages.
 */
export function getMatchedTotal(shareCode: string, baseCode = "NY.GDP.MKTP.CD"): MatchedTotal {
  let total = 0;
  let count = 0;
  const years: number[] = [];
  for (const country of countries) {
    const baseSeries = observations[baseCode]?.[country.code] ?? [];
    const shareSeries = observations[shareCode]?.[country.code] ?? [];
    if (!baseSeries.length || !shareSeries.length) continue;
    const shareByYear = new Map(shareSeries);
    for (let index = baseSeries.length - 1; index >= 0; index--) {
      const [year, baseValue] = baseSeries[index];
      const share = shareByYear.get(year);
      if (typeof share === "number" && Number.isFinite(share) && Number.isFinite(baseValue)) {
        total += (baseValue * share) / 100;
        count += 1;
        years.push(year);
        break;
      }
    }
  }
  if (!count) return { total: null, count: 0, year: null, minYear: null, maxYear: null };
  return {
    total,
    count,
    year: median(years),
    minYear: Math.min(...years),
    maxYear: Math.max(...years)
  };
}

const populationStats = statFor("SP.POP.TOTL");
const gdpStats = statFor("NY.GDP.MKTP.CD");
const birthStats = statFor("SP.DYN.CBRT.IN");
const deathStats = statFor("SP.DYN.CDRT.IN");
const internetStats = statFor("IT.NET.USER.ZS");
const mobileStats = statFor("IT.CEL.SETS.P2");
const broadbandStats = statFor("IT.NET.BBND.P2");
const childrenStats = statFor("SP.POP.0014.TO.ZS");
const olderStats = statFor("SP.POP.65UP.TO.ZS");
const lifeStats = statFor("SP.DYN.LE00.IN");
const urbanStats = statFor("SP.URB.TOTL.IN.ZS");
const electricityStats = statFor("EG.ELC.ACCS.ZS");
const inflationStats = statFor("FP.CPI.TOTL.ZG");
const fdiStats = statFor("BX.KLT.DINV.CD.WD");
const co2Stats = statFor("EN.ATM.CO2E.KT");

const population = populationStats.aggregate;
const gdp = gdpStats.aggregate;
const birthRate = birthStats.weighted;
const deathRate = deathStats.weighted;
const annualBirths = population !== null && birthRate !== null ? (population * birthRate) / 1000 : null;
const annualDeaths = population !== null && deathRate !== null ? (population * deathRate) / 1000 : null;
const netAnnual = annualBirths !== null && annualDeaths !== null ? annualBirths - annualDeaths : null;
const growthRate = population !== null && netAnnual !== null ? (netAnnual / population) * 100 : null;

export const worldSnapshot = {
  population: { value: population, year: populationStats.medianYear, count: populationStats.count } as Figure,
  gdp: { value: gdp, year: gdpStats.medianYear, count: gdpStats.count } as Figure,
  gdpPerCapita: {
    value: gdp !== null && population !== null && population > 0 ? gdp / population : null,
    year: gdpStats.medianYear,
    count: gdpStats.count
  } as Figure,
  birthRate: { value: birthRate, year: birthStats.medianYear, count: birthStats.count } as Figure,
  deathRate: { value: deathRate, year: deathStats.medianYear, count: deathStats.count } as Figure,
  annualBirths,
  annualDeaths,
  netAnnual,
  growthRate,
  internetShare: { value: internetStats.weighted, year: internetStats.medianYear, count: internetStats.count } as Figure,
  mobilePer100: { value: mobileStats.weighted, year: mobileStats.medianYear, count: mobileStats.count } as Figure,
  broadbandPer100: { value: broadbandStats.weighted, year: broadbandStats.medianYear, count: broadbandStats.count } as Figure,
  childrenShare: { value: childrenStats.weighted, year: childrenStats.medianYear, count: childrenStats.count } as Figure,
  olderShare: { value: olderStats.weighted, year: olderStats.medianYear, count: olderStats.count } as Figure,
  lifeExpectancy: { value: lifeStats.weighted, year: lifeStats.medianYear, count: lifeStats.count } as Figure,
  urbanShare: { value: urbanStats.weighted, year: urbanStats.medianYear, count: urbanStats.count } as Figure,
  electricityAccess: { value: electricityStats.weighted, year: electricityStats.medianYear, count: electricityStats.count } as Figure,
  inflation: { value: inflationStats.aggregate, year: inflationStats.medianYear, count: inflationStats.count } as Figure,
  healthSpending: getMatchedTotal("SH.XPD.CHEX.GD.ZS"),
  educationSpending: getMatchedTotal("SE.XPD.TOTL.GD.ZS"),
  exports: getMatchedTotal("NE.EXP.GNFS.ZS"),
  imports: getMatchedTotal("NE.IMP.GNFS.ZS"),
  agriculture: getMatchedTotal("NV.AGR.TOTL.ZS"),
  industry: getMatchedTotal("NV.IND.TOTL.ZS"),
  services: getMatchedTotal("NV.SRV.TOTL.ZS"),
  fdi: { value: fdiStats.sum, year: fdiStats.medianYear, count: fdiStats.count } as Figure,
  co2: { value: co2Stats.aggregate, year: co2Stats.medianYear, count: co2Stats.count } as Figure
};

export function getRankingRows(code: string, order: "desc" | "asc" = "desc", limit = 5) {
  return [...getIndicatorValues(code)]
    .sort((a, b) =>
      order === "asc"
        ? a.point[1] - b.point[1] || a.country.name.localeCompare(b.country.name)
        : b.point[1] - a.point[1] || a.country.name.localeCompare(b.country.name)
    )
    .slice(0, limit)
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

export function getIndicatorBoard() {
  return indicators.map(indicator => {
    const stats = statFor(indicator.code);
    const method =
      indicator.aggregation === "sum"
        ? `Sum of ${stats.count} countries`
        : indicator.aggregation === "weighted"
          ? `Pop.-weighted · ${stats.count} countries`
          : `Median of ${stats.count} countries`;
    return { indicator, value: stats.aggregate, year: stats.medianYear, count: stats.count, method };
  });
}

export function getIndicatorHref(indicator: Indicator) {
  return `/indicators/${indicator.slug}/`;
}
