const root = document.querySelector<HTMLElement>("[data-live-root]");
if (root) {
  const toggle = document.querySelector<HTMLButtonElement>("[data-live-toggle]");
  const parseNumber = (value: string | undefined) =>
    value === undefined || value.trim() === "" ? Number.NaN : Number(value);

  const counters = Array.from(root.querySelectorAll<HTMLElement>("[data-live-counter]")).map(element => ({
    element,
    kind: element.dataset.liveKind ?? "today",
    total: parseNumber(element.dataset.liveTotal),
    target: parseNumber(element.dataset.liveTarget),
    rate: parseNumber(element.dataset.liveRate),
    format: element.dataset.liveFormat ?? "number"
  }));

  const basePopulation = parseNumber(root.dataset.livePopulation);
  const growthPct = parseNumber(root.dataset.liveGrowth);
  const netAnnual = parseNumber(root.dataset.liveNet);
  const loadedAt = Date.now();
  const MS_YEAR = 365.25 * 24 * 60 * 60 * 1000;
  const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const usdFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  let paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timer: number | null = null;

  const currentPopulation = (now: number) =>
    Number.isFinite(basePopulation) && Number.isFinite(growthPct)
      ? basePopulation * Math.pow(1 + growthPct / 100, (now - loadedAt) / MS_YEAR)
      : NaN;

  const dayFraction = (now: number) => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return (now - start.getTime()) / MS_YEAR;
  };

  const pad = (value: number) => String(value).padStart(2, "0");
  const formatCountdown = (milliseconds: number) => {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return "Target reached";
    const seconds = Math.floor(milliseconds / 1000);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${numberFormat.format(days)} days ${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
  };

  const render = () => {
    const now = Date.now();
    const population = currentPopulation(now);
    const fraction = dayFraction(now);
    for (const counter of counters) {
      if (counter.kind === "countdown") {
        const remaining = Number.isFinite(netAnnual) && netAnnual > 0 ? ((counter.target - population) / netAnnual) * MS_YEAR : NaN;
        counter.element.textContent = formatCountdown(remaining);
        continue;
      }
      let value = NaN;
      if (counter.kind === "today") {
        value = counter.total * fraction;
      } else if (counter.kind === "children" || counter.kind === "older" || counter.kind === "online" || counter.kind === "mobile" || counter.kind === "broadband") {
        value = (population * counter.rate) / 100;
      }
      if (!Number.isFinite(value)) {
        counter.element.textContent = "—";
      } else if (counter.format === "usd") {
        counter.element.textContent = usdFormat.format(Math.max(0, value));
      } else if (counter.format === "kt") {
        counter.element.textContent = `${numberFormat.format(value)} kt`;
      } else {
        counter.element.textContent = numberFormat.format(value);
      }
    }
  };

  const setPaused = (next: boolean) => {
    paused = next;
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
    if (toggle) {
      toggle.textContent = paused ? "Resume live counters" : "Pause live counters";
      toggle.setAttribute("aria-pressed", String(paused));
    }
    render();
    if (!paused) {
      timer = window.setInterval(() => {
        if (!document.hidden) render();
      }, 1000);
    }
  };

  toggle?.addEventListener("click", () => setPaused(!paused));
  setPaused(paused);
}
