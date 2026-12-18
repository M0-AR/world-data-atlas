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
const clockFits = [];
for (const width of [1440, 1180, 1024, 981, 820, 390, 320]) {
  await page.setViewportSize({ width, height: 900 });
  const fit = await page.evaluate(() => {
    const card = document.querySelector(".clock-card");
    const value = document.querySelector("[data-clock-value]");
    if (!card || !value) return null;
    const c = card.getBoundingClientRect();
    const style = getComputedStyle(card);
    const contentRight = c.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
    const range = document.createRange();
    range.selectNodeContents(value);
    const textRight = range.getBoundingClientRect().right;
    return { overflow: value.scrollWidth - value.clientWidth, gap: +(contentRight - textRight).toFixed(1) };
  });
  clockFits.push({ width, ...fit });
}
await page.setViewportSize({ width: 1440, height: 900 });
const clockFitOk = clockFits.every(f => f && f.overflow <= 1 && f.gap >= 6);
check("clock value fits inside card across widths", clockFitOk, clockFits.map(f => `${f.width}:${f?.overflow}/${f?.gap}`).join(" "));

// Live counters
const liveToggle = page.locator("[data-live-toggle]");
const liveCounter = page.locator('[data-live-counter][data-live-kind="today"][data-live-format="usd"]').first();
await liveCounter.scrollIntoViewIfNeeded();
const liveBefore = await liveCounter.textContent();
await page.waitForTimeout(1150);
const liveAfter = await liveCounter.textContent();
check("live counters tick", Boolean(liveBefore?.startsWith("$")) && liveAfter !== liveBefore, `${liveBefore} -> ${liveAfter}`);
await liveToggle.click();
const livePausedLabel = (await liveToggle.textContent())?.trim();
const livePausedValue = await liveCounter.textContent();
await page.waitForTimeout(1150);
const livePausedAfter = await liveCounter.textContent();
check("live counters pause", livePausedLabel === "Resume live counters" && livePausedAfter === livePausedValue, `${livePausedValue} -> ${livePausedAfter} (${livePausedLabel})`);
await liveToggle.click();
await page.waitForTimeout(1150);
const liveResumedValue = await liveCounter.textContent();
check("live counters resume", (await liveToggle.textContent())?.trim() === "Pause live counters" && liveResumedValue !== livePausedValue, `${livePausedValue} -> ${liveResumedValue}`);

// Bubble chart
const bubble = page.locator("#countries-in-motion");
await bubble.scrollIntoViewIfNeeded();
const pointCount2024 = await bubble.locator("[data-bubble-points] .bubble-point").count();
const tableRows2024 = await bubble.locator("[data-bubble-tbody] tr").count();
const plotLinks = await bubble.locator("[data-bubble-points] a").count();
const pointHidden = await bubble.locator("[data-bubble-points] .bubble-point").first().getAttribute("aria-hidden");
check("bubble chart keeps plot decorative and table accessible", pointCount2024 === 200 && tableRows2024 === 200 && plotLinks === 0 && pointHidden === "true", `${pointCount2024} points, ${tableRows2024} rows, ${plotLinks} plot links, aria-hidden=${pointHidden}`);

const lastCircle = bubble.locator("[data-bubble-points] .bubble-point circle").last();
await lastCircle.hover({ force: true });
const tooltip = bubble.locator("[data-bubble-tooltip]");
const tooltipText = ((await tooltip.textContent()) ?? "").replace(/\s+/g, " ").trim();
check("bubble hover tooltip", (await tooltip.isVisible()) && tooltipText.includes("GDP per capita"), tooltipText.slice(0, 80));
await page.mouse.move(0, 0);

const details = bubble.locator(".bubble-table-details");
const summary = details.locator("summary");
const summary2024 = (await summary.textContent())?.trim() ?? "";
check("bubble table summary names year", summary2024.includes("2024"), summary2024);
await summary.focus();
await page.keyboard.press("Enter");
const openedByKeyboard = await details.evaluate(element => element.open);
check("bubble data table opens by keyboard", openedByKeyboard, `open=${openedByKeyboard}`);

const yearSlider = bubble.locator("[data-bubble-year]");
await yearSlider.focus();
await yearSlider.press("Home");
await page.waitForTimeout(100);
const points2014 = await bubble.locator("[data-bubble-points] .bubble-point").count();
const rows2014 = await bubble.locator("[data-bubble-tbody] tr").count();
const yearOutput = (await bubble.locator("[data-bubble-year-output]").textContent())?.trim();
const summaryText = (await summary.textContent())?.trim() ?? "";
const captionText = (await bubble.locator("[data-bubble-caption]").textContent())?.trim() ?? "";
check("bubble year slider updates chart and table", yearOutput === "2014" && points2014 === 213 && rows2014 === 213 && summaryText.includes("2014") && captionText.includes("2014"), `${points2014} points, ${rows2014} rows, output=${yearOutput}`);

await bubble.getByLabel("Fertility rate").check();
const metricLabel = (await bubble.locator("[data-bubble-metric-label]").textContent())?.trim();
const gridText = (await bubble.locator("[data-bubble-grid]").textContent()) ?? "";
const bubbleTitle = (await bubble.locator("#bubble-title").textContent()) ?? "";
check("bubble metric switch updates labels", metricLabel === "Fertility rate" && gridText.includes("Fertility rate (births per woman)") && bubbleTitle.includes("fertility rate"), `${metricLabel} · ${bubbleTitle}`);
await bubble.getByLabel("Life expectancy").check();

await yearSlider.evaluate(element => {
  element.value = "2024";
  element.dispatchEvent(new Event("input", { bubbles: true }));
});
const playButton = bubble.locator("[data-bubble-play]");
const playLabelBefore = (await playButton.textContent())?.trim();
await playButton.click();
const playLabelPlaying = (await playButton.textContent())?.trim();
const playYearStart = (await bubble.locator("[data-bubble-year-output]").textContent())?.trim();
await page.waitForTimeout(1050);
const playYearNext = (await bubble.locator("[data-bubble-year-output]").textContent())?.trim();
await playButton.click();
const playLabelPaused = (await playButton.textContent())?.trim();
const playPressed = await playButton.getAttribute("aria-pressed");
check("bubble play and pause animation", playLabelBefore === "Replay 2014–2024" && playLabelPlaying === "Pause animation" && playYearStart === "2014" && playYearNext === "2015" && playLabelPaused === "Play 2014–2024" && playPressed === "false", `${playLabelBefore} -> ${playLabelPlaying}/${playYearStart} -> ${playYearNext} -> ${playLabelPaused}`);

const lastBubbleCircle = bubble.locator("[data-bubble-points] .bubble-point circle").last();
await Promise.all([
  page.waitForURL(/\/countries\//),
  lastBubbleCircle.click({ force: true })
]);
check("bubble point click opens country profile", page.url().includes("/countries/"), page.url());

// Indicator board
await page.goto(`${base}/`, { waitUntil: "networkidle" });
const board = page.locator("#indicator-board");
const boardRowCount = await board.locator("[data-board-row]").count();
const boardIndicatorLinks = await board.locator("tbody th a").count();
const boardHighestLinks = await board.locator("tbody td:nth-child(6) a").count();
const boardLowestLinks = await board.locator("tbody td:nth-child(7) a").count();
const boardText = (await board.locator(".board-table").textContent()) ?? "";
check("indicator board lists all indicators", boardRowCount === 50 && boardIndicatorLinks === 50 && boardHighestLinks === 50 && boardLowestLinks === 50, `${boardRowCount} rows, ${boardIndicatorLinks} indicator links, ${boardHighestLinks} highest, ${boardLowestLinks} lowest`);
check("indicator board has no missing placeholders", !/NaN|undefined|Infinity/.test(boardText), `${boardText.length} characters`);

// Population globe
await page.goto(`${base}/`, { waitUntil: "networkidle" });
const globe = page.locator("[data-population-globe]");
await globe.scrollIntoViewIfNeeded();
await page.waitForFunction(() => document.querySelector("[data-population-globe]")?.dataset.ready === "ready", null, { timeout: 10000 });
const globeLoaded = await globe.evaluate(element => ({
  ready: element.dataset.ready,
  rotating: element.dataset.rotating,
  rotation: element.dataset.rotation,
  tilt: element.dataset.tilt,
  zoom: element.dataset.zoom,
  size: Number(element.dataset.size),
  docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
}));
check("population globe loads with all countries", globeLoaded.ready === "ready" && globeLoaded.rotating === "true" && Number.isFinite(Number(globeLoaded.rotation)) && globeLoaded.tilt === "16.0" && globeLoaded.zoom === "1.00" && globeLoaded.size >= 400 && globeLoaded.docOverflow <= 1, `${globeLoaded.ready} rot=${globeLoaded.rotation} tilt=${globeLoaded.tilt} zoom=${globeLoaded.zoom} size=${globeLoaded.size} overflow=${globeLoaded.docOverflow}`);

await globe.getByRole("button", { name: "Pause rotation" }).click();
await page.waitForTimeout(150);
const globePaused = await globe.getAttribute("data-rotation");
await page.waitForTimeout(550);
const globePausedLater = await globe.getAttribute("data-rotation");
check("population globe pause holds rotation", globePaused === globePausedLater, `${globePaused} -> ${globePausedLater}`);
await globe.getByRole("button", { name: "Play rotation" }).click();
await page.waitForTimeout(550);
const globePlayed = await globe.getAttribute("data-rotation");
check("population globe play resumes rotation", globePlayed !== globePausedLater, `${globePausedLater} -> ${globePlayed}`);
await globe.getByRole("button", { name: "Pause rotation" }).click();
await globe.getByRole("button", { name: "Reset view" }).click();
await page.waitForTimeout(100);
const globeReset = await globe.evaluate(element => ({ rotation: element.dataset.rotation, tilt: element.dataset.tilt, zoom: element.dataset.zoom, active: element.dataset.active }));
check("population globe reset restores the initial view", globeReset.rotation === "-100.0" && globeReset.tilt === "16.0" && globeReset.zoom === "1.00" && globeReset.active === "", JSON.stringify(globeReset));

await globe.locator("[data-pop-globe-zoom-in]").click();
await page.waitForTimeout(100);
const globeZoomedIn = await globe.getAttribute("data-zoom");
await globe.locator("[data-pop-globe-zoom-out]").click();
await page.waitForTimeout(100);
const globeZoomedOut = await globe.getAttribute("data-zoom");
check("population globe zoom buttons change zoom", globeZoomedIn === "1.25" && globeZoomedOut === "1.00", `${globeZoomedIn} -> ${globeZoomedOut}`);

const globeCanvas = globe.locator("[data-pop-globe-canvas]");
await globeCanvas.focus();
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(100);
const globeKeyRotation = await globe.getAttribute("data-rotation");
await page.waitForTimeout(500);
const globeKeyRotationLater = await globe.getAttribute("data-rotation");
check("population globe keyboard rotation holds while focused", globeKeyRotation === "-112.0" && globeKeyRotationLater === globeKeyRotation, `${globeKeyRotation} -> ${globeKeyRotationLater}`);
await page.keyboard.press("Home");
await page.waitForTimeout(100);
const globeHome = await globe.evaluate(element => ({ rotation: element.dataset.rotation, tilt: element.dataset.tilt, zoom: element.dataset.zoom }));
check("population globe Home resets view", globeHome.rotation === "-100.0" && globeHome.tilt === "16.0" && globeHome.zoom === "1.00", JSON.stringify(globeHome));
await globeCanvas.evaluate(element => element.blur());

const globeCanvasBox = await globeCanvas.boundingBox();
await globeCanvas.hover({ position: { x: globeCanvasBox.width * 0.5, y: globeCanvasBox.height * 0.35 } });
await page.waitForTimeout(120);
const globeHoverActive = await globe.getAttribute("data-active");
const globeHoverCaption = ((await globe.locator("[data-pop-globe-caption]").textContent()) ?? "").replace(/\s+/g, " ").trim();
check("population globe hover names the country and value", globeHoverActive === "USA" && globeHoverCaption === "United States — 341,784,857 people (2025)", `${globeHoverActive}: ${globeHoverCaption}`);
await Promise.all([
  page.waitForURL(/\/countries\/united-states\//),
  globeCanvas.click({ position: { x: globeCanvasBox.width * 0.5, y: globeCanvasBox.height * 0.35 } })
]);
check("population globe click opens the country profile", page.url().includes("/countries/united-states/"), page.url());

// Mobile menu
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mpage = await mobile.newPage();
await mpage.goto(`${base}/`, { waitUntil: "networkidle" });
const mobileWidths = await mpage.evaluate(() => ({
  scroll: document.documentElement.scrollWidth,
  client: document.documentElement.clientWidth
}));
check("mobile home has no document overflow", mobileWidths.scroll <= mobileWidths.client + 1, `${mobileWidths.scroll}/${mobileWidths.client}`);
const chartWrapTabIndex = await mpage.locator(".bubble-chart-wrap").getAttribute("tabindex");
check("mobile bubble chart wrapper is keyboard focusable", chartWrapTabIndex === "0", `tabindex=${chartWrapTabIndex}`);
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

// Touch population globe
const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const touchPage = await touch.newPage();
await touchPage.goto(`${base}/`, { waitUntil: "networkidle" });
const touchGlobe = touchPage.locator("[data-population-globe]");
await touchGlobe.scrollIntoViewIfNeeded();
await touchPage.waitForFunction(() => document.querySelector("[data-population-globe]")?.dataset.ready === "ready", null, { timeout: 10000 });
const touchSummary = touchGlobe.locator("summary");
await touchSummary.tap();
await touchPage.waitForSelector("[data-population-globe] details[open]");
await touchPage.waitForTimeout(100);
const touchTable = await touchGlobe.evaluate(element => ({
  rows: element.querySelectorAll("tbody tr").length,
  scrollWidth: element.querySelector(".pop-globe-table-scroll").scrollWidth,
  clientWidth: element.querySelector(".pop-globe-table-scroll").clientWidth,
  docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
}));
check("mobile population globe table lists all countries without page overflow", touchTable.rows === 217 && touchTable.scrollWidth <= touchTable.clientWidth + 1 && touchTable.docOverflow <= 1, JSON.stringify(touchTable));
await touchSummary.tap();
await touchGlobe.getByRole("button", { name: "Pause rotation" }).tap();
await touchGlobe.getByRole("button", { name: "Reset view" }).tap();
await touchPage.waitForTimeout(120);
const touchCanvas = touchGlobe.locator("[data-pop-globe-canvas]");
await touchCanvas.scrollIntoViewIfNeeded();
let touchBox = await touchCanvas.boundingBox();
await touchPage.touchscreen.tap(touchBox.x + touchBox.width * 0.5245, touchBox.y + touchBox.height * 0.3478);
await touchPage.waitForTimeout(180);
const touchSelected = await touchGlobe.getAttribute("data-active");
const touchCaption = ((await touchGlobe.locator("[data-pop-globe-caption]").textContent()) ?? "").replace(/\s+/g, " ").trim();
const touchLink = await touchGlobe.locator("[data-pop-globe-caption] a").getAttribute("href");
check("touch first tap selects a country and exposes its link", touchSelected === "USA" && touchCaption.includes("United States — 341,784,857 people (2025)") && touchCaption.includes("open its data") && touchLink === "/countries/united-states/", `${touchSelected}: ${touchCaption} | ${touchLink}`);
await touchGlobe.getByRole("button", { name: "Play rotation" }).tap();
await touchPage.waitForTimeout(3000);
const touchHeld = await touchGlobe.evaluate(element => ({ rotating: element.dataset.rotating, rotation: element.dataset.rotation }));
check("selected country holds globe rotation", touchHeld.rotating === "true" && touchHeld.rotation === "-100.0", JSON.stringify(touchHeld));
await touchCanvas.scrollIntoViewIfNeeded();
touchBox = await touchCanvas.boundingBox();
await Promise.all([
  touchPage.waitForURL(/\/countries\/united-states\//),
  touchPage.touchscreen.tap(touchBox.x + touchBox.width * 0.5245, touchBox.y + touchBox.height * 0.3478)
]);
check("touch second tap opens the selected country", touchPage.url().includes("/countries/united-states/"), touchPage.url());
await touch.close();

// Reduced motion
const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const reducedPage = await reduced.newPage();
await reducedPage.goto(`${base}/`, { waitUntil: "networkidle" });
const reducedToggle = reducedPage.locator("[data-live-toggle]");
const reducedToggleLabel = (await reducedToggle.textContent())?.trim();
const reducedTogglePressed = await reducedToggle.getAttribute("aria-pressed");
const reducedPlay = reducedPage.locator("[data-bubble-play]");
const reducedPlayLabel = (await reducedPlay.textContent())?.trim();
const reducedPlayPressed = await reducedPlay.getAttribute("aria-pressed");
const reducedYear = (await reducedPage.locator("[data-bubble-year-output]").textContent())?.trim();
check("reduced motion starts live counters paused", reducedToggleLabel === "Resume live counters" && reducedTogglePressed === "true", `${reducedToggleLabel}, pressed=${reducedTogglePressed}`);
check("reduced motion does not autoplay bubble chart", reducedPlayLabel !== "Pause animation" && reducedPlayPressed === "false" && reducedYear === "2024", `${reducedPlayLabel}, pressed=${reducedPlayPressed}, year=${reducedYear}`);
const reducedGlobe = reducedPage.locator("[data-population-globe]");
await reducedGlobe.scrollIntoViewIfNeeded();
await reducedPage.waitForFunction(() => document.querySelector("[data-population-globe]")?.dataset.ready === "ready", null, { timeout: 10000 });
await reducedPage.waitForTimeout(300);
const reducedGlobeBefore = await reducedGlobe.evaluate(element => ({ rotating: element.dataset.rotating, rotation: element.dataset.rotation, label: element.querySelector("[data-pop-globe-rotate]")?.textContent.trim() }));
await reducedPage.waitForTimeout(500);
const reducedGlobeAfter = await reducedGlobe.evaluate(element => ({ rotation: element.dataset.rotation }));
check("reduced motion starts population globe paused", reducedGlobeBefore.rotating === "false" && reducedGlobeBefore.label === "Play rotation" && reducedGlobeBefore.rotation === "-100.0" && reducedGlobeAfter.rotation === reducedGlobeBefore.rotation, `${JSON.stringify(reducedGlobeBefore)} -> ${reducedGlobeAfter.rotation}`);
await reduced.close();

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
