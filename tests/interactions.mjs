import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const base = process.env.INTERACTIONS_BASE_URL ?? "http://127.0.0.1:4321";

async function isUp() {
  try {
    const response = await fetch(base, { signal: AbortSignal.timeout(2000) });
    return response.ok;
  } catch {
    return false;
  }
}

let server = null;
if (!(await isUp())) {
  server = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4321"], { stdio: "ignore" });
  for (let attempt = 0; attempt < 60; attempt++) {
    await delay(500);
    if (await isUp()) break;
  }
  if (!(await isUp())) throw new Error(`Preview server did not start at ${base}`);
}
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};

const browser = await chromium.launch();

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await desktop.newPage();

// Header search combobox
await page.goto(`${base}/`, { waitUntil: "networkidle" });
const input = page.locator("#site-search-input");
await input.focus();
await input.fill("united");
await page.waitForSelector("[data-search-popup]:not([hidden])");
const optionCount = await page.locator("#site-search-list [role='option']").count();
check("search suggestions render", optionCount >= 2, `${optionCount} options`);
await input.press("ArrowDown");
const active = await input.getAttribute("aria-activedescendant");
check("arrow down sets activedescendant", Boolean(active), active ?? "");
await input.press("Enter");
await page.waitForURL(/\/countries\//);
check("enter navigates to suggestion", page.url().includes("/countries/"), page.url());

await page.goto(`${base}/`, { waitUntil: "networkidle" });
await page.locator("#site-search-input").fill("zzzz-no-match");
await page.waitForSelector("[data-search-empty]:not([hidden])");
const emptyText = await page.locator("[data-search-empty]").textContent();
check("empty search state", (emptyText ?? "").includes("No matching"), emptyText ?? "");
await page.locator("#site-search-input").press("Enter");
await page.waitForURL(/\/search\//);
check("enter submits full search", page.url().includes("q=zzzz-no-match"), page.url());

// Countries directory
await page.goto(`${base}/countries/`, { waitUntil: "networkidle" });
const total = await page.locator("[data-country-row]:visible").count();
check("country directory lists all", total === 217, `${total} rows`);
await page.locator("[data-country-filter]").fill("united");
await page.waitForTimeout(100);
const filtered = await page.locator("[data-country-row]:visible").count();
check("country text filter", filtered === 3, `${filtered} rows`);
await page.locator("[data-country-filter]").fill("");
await page.locator("[data-country-region]").selectOption("Europe & Central Asia");
await page.waitForTimeout(100);
const europe = await page.locator("[data-country-row]:visible").count();
check("country region filter", europe > 40 && europe < 80, `${europe} rows`);
await page.locator("[data-country-region]").selectOption("");
await page.locator("[data-country-sort]").selectOption("population-desc");
await page.waitForTimeout(100);
const firstName = await page.locator("[data-country-row]:visible").first().getAttribute("data-name");
check("country population sort", firstName === "india" || firstName === "china", firstName ?? "");

// Indicators directory
await page.goto(`${base}/indicators/?category=health`, { waitUntil: "networkidle" });
const healthCount = await page.locator("[data-indicator-row]:visible").count();
const categoryValue = await page.locator("[data-indicator-category]").inputValue();
check("indicator category deep link", healthCount === 8 && categoryValue === "health", `${healthCount} rows, select=${categoryValue}`);
await page.locator("[data-indicator-category]").selectOption("");
await page.locator("[data-indicator-filter]").fill("co2");
await page.waitForTimeout(100);
const co2Count = await page.locator("[data-indicator-row]:visible").count();
check("indicator text filter", co2Count >= 1, `${co2Count} rows`);

// Compare tool
await page.goto(`${base}/compare/?a=united-states&b=china`, { waitUntil: "networkidle" });
await page.waitForSelector("table.compare-table");
const selectA = await page.locator("[data-compare-a]").inputValue();
const selectB = await page.locator("[data-compare-b]").inputValue();
check("compare reads query params", selectA === "united-states" && selectB === "china", `${selectA} vs ${selectB}`);
const rows = await page.locator("table.compare-table tbody tr").count();
check("compare renders rows", rows >= 10, `${rows} rows`);
await page.locator("[data-compare-swap]").click();
await page.waitForTimeout(150);
const swappedA = await page.locator("[data-compare-a]").inputValue();
const swappedB = await page.locator("[data-compare-b]").inputValue();
check("compare swap", swappedA === "china" && swappedB === "united-states", `${swappedA} vs ${swappedB}`);
const downloadPromise = page.waitForEvent("download");
await page.locator("[data-compare-download]").click();
const download = await downloadPromise;
const downloadPath = await download.path();
const csv = await readFile(downloadPath, "utf8");
check("compare CSV download", csv.split("\n")[0].toLowerCase().includes("indicator") && csv.split("\n").length >= 50, `${download.suggestedFilename()} ${csv.length} bytes`);

// Search page
await page.goto(`${base}/search/?q=population`, { waitUntil: "networkidle" });
await page.waitForSelector(".search-results li");
const searchCount = await page.locator(".search-results li").count();
check("search page results", searchCount >= 5, `${searchCount} results`);

// World clock pause/resume
await page.goto(`${base}/`, { waitUntil: "networkidle" });
const clock = page.locator("[data-clock-value]");
const before = await clock.textContent();
await page.locator("[data-clock-toggle]").click();
const pausedLabel = await page.locator("[data-clock-toggle]").textContent();
await page.waitForTimeout(2200);
const paused = await clock.textContent();
check("clock pauses", pausedLabel === "Resume clock" && paused === before, `${before} -> ${paused} (${pausedLabel})`);
await page.locator("[data-clock-toggle]").click();
await page.waitForTimeout(2200);
const resumed = await clock.textContent();
const resumedLabel = await page.locator("[data-clock-toggle]").textContent();
check("clock resumes", resumedLabel === "Pause clock" && resumed !== paused, `${paused} -> ${resumed} (${resumedLabel})`);

// Mobile menu
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mpage = await mobile.newPage();
await mpage.goto(`${base}/`, { waitUntil: "networkidle" });
await mpage.locator("[data-menu-toggle]").click();
const openExpanded = await mpage.locator("[data-menu-toggle]").getAttribute("aria-expanded");
const navVisible = await mpage.locator("[data-site-nav]").isVisible();
check("mobile menu opens", openExpanded === "true" && navVisible, `expanded=${openExpanded}`);
await mpage.keyboard.press("Escape");
const closedExpanded = await mpage.locator("[data-menu-toggle]").getAttribute("aria-expanded");
const navClosed = await mpage.locator("[data-site-nav]").isVisible();
check("mobile menu escape closes", closedExpanded === "false" && !navClosed, `expanded=${closedExpanded}`);
await mpage.locator("[data-menu-toggle]").click();
await mpage.locator("[data-site-nav] a[href='/countries/']").click();
await mpage.waitForURL(/\/countries\//);
check("mobile nav link navigates", mpage.url().includes("/countries/"), mpage.url());

// Endpoints and headers
for (const [path, type] of [
  ["/search-index.json", "application/json"],
  ["/data/compare.json", "application/json"],
  ["/data/world-data-atlas.json", "application/json"],
  ["/data/latest.csv", "text/csv"],
  ["/data/indicators/population.csv", "text/csv"],
  ["/sitemap-index.xml", "xml"],
  ["/robots.txt", "text/plain"]
]) {
  const response = await page.request.get(`${base}${path}`);
  const contentType = response.headers()["content-type"] ?? "";
  check(`endpoint ${path}`, response.ok() && contentType.includes(type), `${response.status()} ${contentType}`);
}

const robots = await (await page.request.get(`${base}/robots.txt`)).text();
check("robots points to sitemap", robots.includes("Sitemap: https://world-data-atlas.pages.dev/sitemap-index.xml"), robots.trim().split("\n").pop() ?? "");

const unknown = await page.request.get(`${base}/definitely-not-a-page`);
check("unknown route serves 404", unknown.status() === 404, String(unknown.status()));

await desktop.close();
await mobile.close();
await browser.close();
if (server) server.kill("SIGTERM");

const failed = results.filter(result => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} interaction checks passed.`);
if (failed.length) process.exit(1);
