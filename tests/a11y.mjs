import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const BASE_URL = process.env.A11Y_BASE_URL ?? "http://127.0.0.1:4321";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const pages = [
  { label: "Home", path: "/" },
  { label: "Countries", path: "/countries/" },
  { label: "Country profile", path: "/countries/united-states/" },
  { label: "Country profile (sparse)", path: "/countries/afghanistan/" },
  { label: "Indicators", path: "/indicators/" },
  { label: "Indicator ranking", path: "/indicators/population/", waitFor: "table" },
  { label: "Indicator with chart", path: "/indicators/co2-emissions-per-capita/" },
  { label: "Compare", path: "/compare/?a=united-states&b=china", waitFor: "table.compare-table" },
  { label: "Search", path: "/search/?q=population", waitFor: ".search-results li" },
  { label: "Sources", path: "/sources/" },
  { label: "Downloads", path: "/downloads/" },
  { label: "Preview tour", path: "/preview.html" },
  { label: "Not found", path: "/404/" }
];

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 }
];

async function isUp() {
  try {
    const response = await fetch(BASE_URL, { signal: AbortSignal.timeout(2000) });
    return response.ok;
  } catch {
    return false;
  }
}

let server = null;

async function ensureServer() {
  if (await isUp()) return;
  console.log(`Starting preview server at ${BASE_URL}…`);
  server = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4321"], {
    stdio: "ignore",
    detached: false
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    await delay(500);
    if (await isUp()) return;
  }
  throw new Error(`Preview server did not start at ${BASE_URL}`);
}

function summarize(violations) {
  return violations.map(violation => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.length,
    targets: violation.nodes.slice(0, 4).map(node => node.target.join(" "))
  }));
}

await ensureServer();
console.log(`Running axe-core WCAG 2.2 A/AA checks against ${BASE_URL}`);

const browser = await chromium.launch();
let failures = 0;
let checks = 0;

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: "reduce"
    });

    for (const entry of pages) {
      const page = await context.newPage();
      await page.goto(`${BASE_URL}${entry.path}`, { waitUntil: "networkidle" });
      if (entry.waitFor) {
        await page.waitForSelector(entry.waitFor, { timeout: 10000 }).catch(() => {});
      }
      await delay(150);

      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      checks += 1;
      if (results.violations.length) {
        failures += 1;
        console.error(`\n✗ ${viewport.name} ${entry.label} (${entry.path})`);
        for (const violation of summarize(results.violations)) {
          console.error(`  - ${violation.id} [${violation.impact}] ${violation.help}`);
          console.error(`    ${violation.nodes} node(s): ${violation.targets.join(" | ")}`);
        }
      } else {
        console.log(`✓ ${viewport.name} ${entry.label}`);
      }
      await page.close();
    }

    const interactionPage = await context.newPage();
    await interactionPage.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    if (viewport.name === "mobile") {
      await interactionPage.click("[data-menu-toggle]");
      await interactionPage.waitForSelector(".site-nav.is-open");
    } else {
      const input = interactionPage.locator("#site-search-input");
      await input.focus();
      await input.fill("pop");
      await interactionPage.waitForSelector("[data-search-popup]:not([hidden])");
    }
    const interactionResults = await new AxeBuilder({ page: interactionPage }).withTags(TAGS).analyze();
    checks += 1;
    const label = viewport.name === "mobile" ? "Home with menu open" : "Home with search open";
    if (interactionResults.violations.length) {
      failures += 1;
      console.error(`\n✗ ${viewport.name} ${label}`);
      for (const violation of summarize(interactionResults.violations)) {
        console.error(`  - ${violation.id} [${violation.impact}] ${violation.help}`);
        console.error(`    ${violation.nodes} node(s): ${violation.targets.join(" | ")}`);
      }
    } else {
      console.log(`✓ ${viewport.name} ${label}`);
    }
    await interactionPage.close();

    const detailsPage = await context.newPage();
    await detailsPage.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    await detailsPage.locator(".bubble-table-details summary").click();
    await detailsPage.waitForSelector(".bubble-table-details[open]");
    const detailsResults = await new AxeBuilder({ page: detailsPage }).withTags(TAGS).analyze();
    checks += 1;
    const detailsLabel = "Home with bubble table open";
    if (detailsResults.violations.length) {
      failures += 1;
      console.error(`\n✗ ${viewport.name} ${detailsLabel}`);
      for (const violation of summarize(detailsResults.violations)) {
        console.error(`  - ${violation.id} [${violation.impact}] ${violation.help}`);
        console.error(`    ${violation.nodes} node(s): ${violation.targets.join(" | ")}`);
      }
    } else {
      console.log(`✓ ${viewport.name} ${detailsLabel}`);
    }
    await detailsPage.close();

    const populationPage = await context.newPage();
    await populationPage.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    await populationPage.locator("[data-population-globe]").scrollIntoViewIfNeeded();
    await populationPage.waitForFunction(() => document.querySelector("[data-population-globe]")?.dataset.ready === "ready", null, { timeout: 10000 });
    await populationPage.locator("[data-population-globe] summary").click();
    await populationPage.waitForSelector("[data-population-globe] details[open]");
    const populationResults = await new AxeBuilder({ page: populationPage }).withTags(TAGS).analyze();
    checks += 1;
    const populationLabel = "Home with population table open";
    if (populationResults.violations.length) {
      failures += 1;
      console.error(`\n✗ ${viewport.name} ${populationLabel}`);
      for (const violation of summarize(populationResults.violations)) {
        console.error(`  - ${violation.id} [${violation.impact}] ${violation.help}`);
        console.error(`    ${violation.nodes} node(s): ${violation.targets.join(" | ")}`);
      }
    } else {
      console.log(`✓ ${viewport.name} ${populationLabel}`);
    }
    await populationPage.close();
    await context.close();
  }
} finally {
  await browser.close();
  if (server) {
    server.kill("SIGTERM");
  }
}

console.log(`\n${checks - failures}/${checks} axe checks passed.`);
if (failures) {
  console.error(`${failures} page check(s) reported WCAG violations.`);
  process.exit(1);
}
