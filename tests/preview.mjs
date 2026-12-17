import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const origin = process.env.PREVIEW_BASE_URL ?? "http://127.0.0.1:4321";
const basePath = process.env.BASE_PATH ?? "";
const base = `${origin}${basePath}`;
const pageUrl = `${base}/preview.html`;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MISSION_ANSWERS = [1, 0, 2, 1, 2, 3, 0, 1];
const QUIZ_ANSWERS = [0, 2, 1, 1, 2, 1, 0, 1, 0, 1, 0, 2];

async function isUp() {
  try {
    const response = await fetch(pageUrl, { signal: AbortSignal.timeout(2000) });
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
  if (!(await isUp())) throw new Error(`Preview server did not start at ${pageUrl}`);
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};

async function attachErrors(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));
  page.on("console", message => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function answerQuiz(page, indexes) {
  for (let step = 0; step < indexes.length; step++) {
    await page.locator("[data-quiz-options] button").nth(indexes[step]).click();
    await page.waitForTimeout(80);
    const next = page.locator("[data-quiz-next]");
    const enabled = await next.isVisible();
    if (!enabled) return false;
    await next.click();
    await page.waitForTimeout(80);
  }
  return true;
}

const browser = await chromium.launch();
let failures = 0;

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await desktop.newPage();
  const errors = await attachErrors(page);
  await page.goto(pageUrl, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(900);

  check("preview title", (await page.title()).includes("Interactive tour"), await page.title());
  check("six demo tabs render", (await page.locator("[data-demo-tab]").count()) === 6);
  const poster = await page.evaluate(() => {
    const img = document.querySelector("[data-demo-poster]");
    return img ? { w: img.naturalWidth, h: img.naturalHeight } : null;
  });
  check("demo poster loads", poster?.w === 1280 && poster?.h === 800, JSON.stringify(poster));

  await page.locator("#demo-tab-home").focus();
  await page.keyboard.press("ArrowRight");
  const keyboardState = await page.evaluate(() => ({
    selected: document.querySelector("[data-demo-tab][aria-selected='true']")?.id,
    focused: document.activeElement?.id,
    labelledby: document.querySelector("#demo-panel")?.getAttribute("aria-labelledby")
  }));
  check("tabs support arrow keys", keyboardState.selected === "demo-tab-country" && keyboardState.focused === "demo-tab-country" && keyboardState.labelledby === "demo-tab-country", JSON.stringify(keyboardState));

  const tabCount = await page.locator("[data-demo-tab]").count();
  const expectedHeadings = ["The world, in context.", "United States", "Life expectancy at birth", "Compare two countries.", "Find a country or indicator.", "Take the numbers with you."];
  for (let index = 0; index < tabCount; index++) {
    await page.locator("[data-demo-tab]").nth(index).click();
    const liveBefore = await page.locator("[data-demo] .pv-stage").evaluate(el => el.classList.contains("is-live"));
    const framesBefore = await page.locator("[data-demo-frame-wrap] iframe").count();
    if (liveBefore || framesBefore) {
      check(`tab ${index} resets to poster`, false);
      continue;
    }
    await page.locator("[data-demo-launch]").click();
    await page.waitForFunction(() => document.querySelector("[data-demo] .pv-stage").classList.contains("is-live"), null, { timeout: 15000 });
    const frame = page.frameLocator("[data-demo-frame-wrap] iframe");
    await frame.locator("h1").first().waitFor({ timeout: 10000 });
    const heading = (await frame.locator("h1").first().textContent()).trim();
    const src = await page.locator("[data-demo-frame-wrap] iframe").getAttribute("src");
    check(`tab ${index} loads live frame`, heading === expectedHeadings[index] && src.startsWith(base), `${heading} | ${src}`);
  }

  await page.locator("#mission").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector("[data-mission-shell]")?.classList.contains("is-ready"), null, { timeout: 12000 });
  await page.waitForTimeout(600);
  const missionStart = await page.evaluate(() => ({
    question: document.querySelector("[data-mission-question]")?.textContent.trim(),
    options: document.querySelectorAll("[data-mission-options] button").length,
    labels: document.querySelectorAll("[data-mission-labels] .atl3d-label").length,
    enabledChips: [...document.querySelectorAll("[data-mission-node]")].filter(button => !button.disabled).length,
    api: Boolean(window.Atlas3D),
    canvas: (() => { const canvas = document.querySelector("#mission-canvas"); return canvas ? [canvas.clientWidth, canvas.clientHeight] : null; })()
  }));
  check("mission starts with answer choices", missionStart.options === 4 && !missionStart.question.includes("Loading") && missionStart.api, JSON.stringify(missionStart));
  check("mission globe has labels and canvas", missionStart.labels >= 14 && missionStart.canvas[0] > 300 && missionStart.canvas[1] > 300, JSON.stringify(missionStart));
  check("mission chips start locked", missionStart.enabledChips === 0);

  const pauseBefore = await page.locator("[data-mission-pause]").textContent();
  await page.locator("[data-mission-pause]").click();
  await page.waitForTimeout(150);
  const pauseAfter = await page.locator("[data-mission-pause]").textContent();
  check("mission pause toggles", pauseBefore.trim() !== pauseAfter.trim(), `${pauseBefore.trim()} -> ${pauseAfter.trim()}`);
  await page.locator("[data-mission-pause]").click();

  for (let round = 0; round < MISSION_ANSWERS.length; round++) {
    await page.locator("[data-mission-options] button").nth(MISSION_ANSWERS[round]).click();
    await page.waitForTimeout(120);
    const feedback = await page.locator("[data-mission-feedback]").textContent();
    const next = page.locator("[data-mission-next]");
    if (!feedback.includes("Correct") || await next.isHidden()) {
      check(`mission round ${round + 1} accepts correct answer`, false, feedback.trim().slice(0, 60));
      break;
    }
    await next.click();
    await page.waitForTimeout(120);
  }

  const missionDone = await page.evaluate(() => ({
    progress: document.querySelector("[data-mission-progress-hud]")?.textContent.trim(),
    doneVisible: !document.querySelector("[data-mission-done]")?.hidden,
    enabledChips: [...document.querySelectorAll("[data-mission-node]")].filter(button => !button.disabled).length,
    saved: JSON.parse(localStorage.getItem("wda-preview-mission-v1") || "null")
  }));
  check("mission completes all eight concepts", missionDone.doneVisible && missionDone.progress === "8 / 8 nodes" && missionDone.enabledChips === 8 && missionDone.saved?.completed?.length === 8, JSON.stringify(missionDone));

  await page.locator("[data-mission-node]").first().click();
  const chipCaption = await page.locator("[data-mission-caption]").textContent();
  check("unlocked concept chip updates caption", chipCaption.trim().startsWith("Total vs rate"), chipCaption.trim().slice(0, 70));

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("[data-mission-shell]")?.classList.contains("is-ready"), null, { timeout: 12000 });
  await page.waitForTimeout(900);
  const restored = await page.evaluate(() => ({
    doneVisible: !document.querySelector("[data-mission-done]")?.hidden,
    enabledChips: [...document.querySelectorAll("[data-mission-node]")].filter(button => !button.disabled).length,
    status: document.querySelector("[data-mission-status]")?.textContent.trim()
  }));
  check("mission progress restores after reload", restored.doneVisible && restored.enabledChips === 8 && restored.status.includes("8 of 8 concepts restored"), JSON.stringify(restored));

  await page.locator("[data-mission-restart-done]").click();
  await page.waitForTimeout(500);
  const restarted = await page.evaluate(() => ({
    doneHidden: document.querySelector("[data-mission-done]")?.hidden,
    cardHidden: document.querySelector("[data-mission-card]")?.hidden,
    enabledChips: [...document.querySelectorAll("[data-mission-node]")].filter(button => !button.disabled).length,
    progress: document.querySelector("[data-mission-progress-hud]")?.textContent.trim(),
    saved: JSON.parse(localStorage.getItem("wda-preview-mission-v1") || "null")
  }));
  check("mission restart clears network", restarted.doneHidden && !restarted.cardHidden && restarted.enabledChips === 0 && restarted.progress === "0 / 8 nodes" && restarted.saved?.completed?.length === 0, JSON.stringify(restarted));

  await page.locator("#academy").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  check("quiz starts with four options and no next button", (await page.locator("[data-quiz-options] button").count()) === 4 && await page.locator("[data-quiz-next]").isHidden());
  await page.locator("[data-quiz-options] button").nth(1).click();
  await page.waitForTimeout(120);
  const wrongFeedback = await page.locator("[data-quiz-feedback]").textContent();
  check("quiz explains a wrong answer", wrongFeedback.includes("Not quite") && await page.locator("[data-quiz-next]").isVisible(), wrongFeedback.trim().slice(0, 60));
  await page.locator("[data-quiz-next]").click();
  await page.waitForTimeout(120);
  await answerQuiz(page, QUIZ_ANSWERS.slice(1));
  await page.waitForTimeout(250);
  const quizResult = await page.evaluate(() => ({
    title: document.querySelector("[data-quiz-result-title]")?.textContent.trim(),
    score: document.querySelector("[data-quiz-score]")?.textContent.trim(),
    resultVisible: !document.querySelector("[data-quiz-result]")?.hidden
  }));
  check("quiz scores and titles a strong run", quizResult.resultVisible && quizResult.score === "11" && quizResult.title === "Evidence-led strategist", JSON.stringify(quizResult));

  await page.locator("[data-quiz-restart]").click();
  await page.waitForTimeout(200);
  await answerQuiz(page, QUIZ_ANSWERS);
  await page.waitForTimeout(250);
  const perfect = await page.evaluate(() => ({
    title: document.querySelector("[data-quiz-result-title]")?.textContent.trim(),
    score: document.querySelector("[data-quiz-score]")?.textContent.trim(),
    progress: document.querySelector("[data-quiz-progress]")?.textContent.trim()
  }));
  check("quiz perfect run reaches leader title", perfect.title === "Atlas-level data leader" && perfect.score === "12" && perfect.progress === "12 of 12", JSON.stringify(perfect));

  await page.locator("[data-quiz-restart]").click();
  await page.waitForTimeout(200);
  const quizReset = await page.evaluate(() => ({
    bodyHidden: document.querySelector("[data-quiz-body]")?.hidden,
    resultHidden: document.querySelector("[data-quiz-result]")?.hidden,
    score: document.querySelector("[data-quiz-score]")?.textContent.trim(),
    nextHidden: document.querySelector("[data-quiz-next]")?.hidden
  }));
  check("quiz restart resets state", !quizReset.bodyHidden && quizReset.resultHidden && quizReset.score === "0" && quizReset.nextHidden, JSON.stringify(quizReset));

  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check("desktop has no horizontal overflow", overflow.sw <= overflow.cw, JSON.stringify(overflow));
  check("desktop page produced no console or runtime errors", errors.length === 0, errors.join(" | ").slice(0, 160));

  const axe = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  check("preview passes axe WCAG 2.2 AA checks", axe.violations.length === 0, axe.violations.map(v => `${v.id}(${v.nodes.length})`).join(", "));
  await desktop.close();

  const reduced = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const reducedPage = await reduced.newPage();
  const reducedErrors = await attachErrors(reducedPage);
  await reducedPage.goto(pageUrl, { waitUntil: "networkidle" });
  await reducedPage.waitForFunction(() => document.querySelector("[data-mission-shell]")?.classList.contains("is-ready"), null, { timeout: 12000 });
  await reducedPage.waitForTimeout(700);
  const reducedState = await reducedPage.evaluate(() => ({
    revealVisible: [...document.querySelectorAll(".pv-reveal")].every(el => el.classList.contains("is-visible") || !document.documentElement.classList.contains("pv-anim")),
    pauseLabel: document.querySelector("[data-mission-pause]")?.textContent.trim(),
    paused: Boolean(window.Atlas3D) && document.querySelector("[data-mission-shell]")?.id !== undefined
  }));
  check("reduced motion starts globe paused and skips reveal animation", reducedState.revealVisible && reducedState.pauseLabel === "Play 3D", JSON.stringify(reducedState));
  const reducedAxe = await new AxeBuilder({ page: reducedPage }).withTags(TAGS).analyze();
  check("reduced-motion preview passes axe", reducedAxe.violations.length === 0, reducedAxe.violations.map(v => v.id).join(", "));
  check("reduced-motion preview has no runtime errors", reducedErrors.length === 0, reducedErrors.join(" | ").slice(0, 160));
  await reduced.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const mobilePage = await mobile.newPage();
  const mobileErrors = await attachErrors(mobilePage);
  await mobilePage.goto(pageUrl, { waitUntil: "networkidle" });
  await mobilePage.waitForTimeout(900);
  const mobileOverflow = await mobilePage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check("mobile has no horizontal overflow", mobileOverflow.sw <= mobileOverflow.cw, JSON.stringify(mobileOverflow));
  const mobileAxe = await new AxeBuilder({ page: mobilePage }).withTags(TAGS).analyze();
  check("mobile preview passes axe", mobileAxe.violations.length === 0, mobileAxe.violations.map(v => `${v.id}(${v.nodes.length})`).join(", "));
  check("mobile preview has no runtime errors", mobileErrors.length === 0, mobileErrors.join(" | ").slice(0, 160));
  await mobile.close();
} finally {
  await browser.close();
  if (server) server.kill();
}

const fallbackBrowser = await chromium.launch({ args: ["--disable-webgl", "--disable-webgl2", "--disable-gpu"] });
try {
  const fallbackContext = await fallbackBrowser.newContext({ viewport: { width: 1280, height: 900 } });
  const fallbackPage = await fallbackContext.newPage();
  const fallbackErrors = await attachErrors(fallbackPage);
  await fallbackPage.goto(pageUrl, { waitUntil: "networkidle" });
  await fallbackPage.waitForTimeout(3400);
  const fallback = await fallbackPage.evaluate(() => ({
    shell: document.querySelector("[data-mission-shell]")?.className,
    fallbackHidden: document.querySelector("[data-mission-fallback]")?.hidden,
    pauseDisabled: document.querySelector("[data-mission-pause]")?.disabled,
    options: document.querySelectorAll("[data-mission-options] button").length
  }));
  check("mission falls back without WebGL", fallback.shell.includes("is-fallback") && fallback.fallbackHidden === false && fallback.pauseDisabled && fallback.options === 4, JSON.stringify(fallback));
  await fallbackPage.locator("[data-mission-options] button").nth(MISSION_ANSWERS[0]).click();
  await fallbackPage.waitForTimeout(250);
  const fallbackProgress = await fallbackPage.evaluate(() => ({
    feedback: document.querySelector("[data-mission-feedback]")?.textContent.trim(),
    enabledChips: [...document.querySelectorAll("[data-mission-node]")].filter(button => !button.disabled).length
  }));
  check("mission still works in fallback", fallbackProgress.feedback.includes("Correct") && fallbackProgress.enabledChips === 1, JSON.stringify(fallbackProgress));
  check("fallback mission has no runtime errors", fallbackErrors.length === 0, fallbackErrors.join(" | ").slice(0, 160));
  await fallbackContext.close();
} finally {
  await fallbackBrowser.close();
}

failures = results.filter(result => !result.ok).length;
console.log(`\n${results.length - failures}/${results.length} preview checks passed.`);
if (failures > 0) process.exitCode = 1;
