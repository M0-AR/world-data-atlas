type Metric = "life" | "fertility";

type BubbleRow = {
  code: string;
  name: string;
  slug: string;
  region: string;
  year: number;
  x: number;
  life: number;
  fertility: number;
  population: number;
};

type ChartConfig = {
  base: string;
  years: number[];
  width: number;
  height: number;
  margin: { top: number; right: number; bottom: number; left: number };
  xDomain: [number, number];
  yDomains: { life: [number, number]; fertility: [number, number] };
  xTicks: number[];
  yTicks: { life: number[]; fertility: number[] };
  maxPopulation: number;
  colors: Record<string, string>;
  rows: BubbleRow[];
};

const SVG_NS = "http://www.w3.org/2000/svg";
const section = document.querySelector<HTMLElement>("#countries-in-motion");
const dataElement = document.getElementById("bubble-data");
if (section && dataElement?.textContent) {
  const config = JSON.parse(dataElement.textContent) as ChartConfig;
  const svg = section.querySelector<SVGSVGElement>("[data-bubble-svg]");
  const gridGroup = section.querySelector<SVGGElement>("[data-bubble-grid]");
  const pointsGroup = section.querySelector<SVGGElement>("[data-bubble-points]");
  const titleElement = section.querySelector<SVGTitleElement>("#bubble-title");
  const descElement = section.querySelector<SVGDescElement>("#bubble-desc");
  const tooltip = section.querySelector<HTMLElement>("[data-bubble-tooltip]");
  const chartWrap = section.querySelector<HTMLElement>(".bubble-chart-wrap");
  const yearInput = section.querySelector<HTMLInputElement>("[data-bubble-year]");
  const yearOutput = section.querySelector<HTMLOutputElement>("[data-bubble-year-output]");
  const yearLabel = section.querySelector<HTMLElement>("[data-bubble-year-label]");
  const countLabel = section.querySelector<HTMLElement>("[data-bubble-count]");
  const metricLabel = section.querySelector<HTMLElement>("[data-bubble-metric-label]");
  const playButton = section.querySelector<HTMLButtonElement>("[data-bubble-play]");
  const tableBody = section.querySelector<HTMLTableSectionElement>("[data-bubble-tbody]");
  const tableCaption = section.querySelector<HTMLElement>("[data-bubble-caption]");
  const detailsSummary = section.querySelector<HTMLElement>(".bubble-table-details summary");
  const metricInputs = Array.from(section.querySelectorAll<HTMLInputElement>('input[name="bubble-metric"]'));

  if (svg && gridGroup && pointsGroup && titleElement && descElement && yearInput && tableBody) {
    const plotWidth = config.width - config.margin.left - config.margin.right;
    const plotHeight = config.height - config.margin.top - config.margin.bottom;
    const xMinimum = Math.log10(config.xDomain[0]);
    const xMaximum = Math.log10(config.xDomain[1]);
    const xScale = (value: number) =>
      config.margin.left + ((Math.log10(value) - xMinimum) / (xMaximum - xMinimum)) * plotWidth;
    const yScale = (metric: Metric, value: number) => {
      const [minimum, maximum] = config.yDomains[metric];
      return config.margin.top + (1 - (value - minimum) / (maximum - minimum)) * plotHeight;
    };
    const radius = (population: number) => Math.max(2, 2 + 30 * Math.sqrt(population / config.maxPopulation));
    const xLabel = (value: number) => (value >= 1000 ? `$${value / 1000}k` : `$${value}`);

    const currencyFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
    const compactFormat = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
    const fixedFormats = new Map<number, Intl.NumberFormat>();
    const formatNumber = (value: number, decimals: number) => {
      let formatter = fixedFormats.get(decimals);
      if (!formatter) {
        formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
        fixedFormats.set(decimals, formatter);
      }
      return formatter.format(value);
    };
    const formatCompact = (value: number) => compactFormat.format(value);

    const rowsByYear = new Map<number, BubbleRow[]>();
    for (const row of config.rows) {
      const bucket = rowsByYear.get(row.year) ?? [];
      bucket.push(row);
      rowsByYear.set(row.year, bucket);
    }

    let year = config.years[config.years.length - 1] ?? 2024;
    let metric: Metric = "life";
    let playing = false;
    let playTimer: number | null = null;
    let currentByCode = new Map<string, BubbleRow>();
    const nodes = new Map<string, { anchor: SVGGElement; circle: SVGCircleElement; href: string }>();

    const makeSvgElement = <T extends SVGElement>(tag: string) =>
      document.createElementNS(SVG_NS, tag) as T;

    const renderGrid = () => {
      gridGroup.replaceChildren();
      const yTicks = config.yTicks[metric];
      for (const tick of yTicks) {
        const y = yScale(metric, tick);
        const line = makeSvgElement<SVGLineElement>("line");
        line.setAttribute("class", "bubble-grid-line");
        line.setAttribute("x1", String(config.margin.left));
        line.setAttribute("x2", String(config.width - config.margin.right));
        line.setAttribute("y1", y.toFixed(1));
        line.setAttribute("y2", y.toFixed(1));
        gridGroup.appendChild(line);

        const label = makeSvgElement<SVGTextElement>("text");
        label.setAttribute("class", "bubble-axis-label");
        label.setAttribute("x", String(config.margin.left - 10));
        label.setAttribute("y", (y + 4).toFixed(1));
        label.setAttribute("text-anchor", "end");
        label.textContent = String(tick);
        gridGroup.appendChild(label);
      }
      for (const tick of config.xTicks) {
        const x = xScale(tick);
        const line = makeSvgElement<SVGLineElement>("line");
        line.setAttribute("class", "bubble-grid-line");
        line.setAttribute("x1", x.toFixed(1));
        line.setAttribute("x2", x.toFixed(1));
        line.setAttribute("y1", String(config.margin.top));
        line.setAttribute("y2", String(config.height - config.margin.bottom));
        gridGroup.appendChild(line);

        const label = makeSvgElement<SVGTextElement>("text");
        label.setAttribute("class", "bubble-axis-label");
        label.setAttribute("x", x.toFixed(1));
        label.setAttribute("y", String(config.height - config.margin.bottom + 20));
        label.setAttribute("text-anchor", "middle");
        label.textContent = xLabel(tick);
        gridGroup.appendChild(label);
      }

      const xTitle = makeSvgElement<SVGTextElement>("text");
      xTitle.setAttribute("class", "bubble-axis-title");
      xTitle.setAttribute("x", String(config.margin.left + plotWidth / 2));
      xTitle.setAttribute("y", String(config.height - 12));
      xTitle.setAttribute("text-anchor", "middle");
      xTitle.textContent = "GDP per capita (current US$, log scale)";
      gridGroup.appendChild(xTitle);

      const yTitle = makeSvgElement<SVGTextElement>("text");
      yTitle.setAttribute("class", "bubble-axis-title");
      yTitle.setAttribute("transform", `translate(18 ${config.margin.top + plotHeight / 2}) rotate(-90)`);
      yTitle.setAttribute("text-anchor", "middle");
      yTitle.textContent = metric === "life" ? "Life expectancy (years)" : "Fertility rate (births per woman)";
      gridGroup.appendChild(yTitle);
    };

    const hideTooltip = () => {
      if (tooltip) tooltip.hidden = true;
    };

    const positionTooltip = (event: PointerEvent) => {
      if (!tooltip || !chartWrap) return;
      const rect = chartWrap.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const left = Math.max(8, Math.min(event.clientX - rect.left + 14, rect.width - tooltipRect.width - 8));
      const top = Math.max(8, event.clientY - rect.top - tooltipRect.height - 14);
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    };

    const showTooltip = (row: BubbleRow, event: PointerEvent) => {
      if (!tooltip) return;
      tooltip.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = row.name;
      const subheading = document.createElement("span");
      subheading.className = "bubble-tooltip-sub";
      subheading.textContent = `${row.year} · ${row.region}`;
      tooltip.append(heading, subheading);
      const lines = [
        `GDP per capita: ${currencyFormat.format(row.x)}`,
        `Life expectancy: ${formatNumber(row.life, 1)} years`,
        `Fertility: ${formatNumber(row.fertility, 2)} births per woman`,
        `Population: ${formatCompact(row.population)}`
      ];
      for (const line of lines) {
        const item = document.createElement("span");
        item.textContent = line;
        tooltip.appendChild(item);
      }
      tooltip.hidden = false;
      positionTooltip(event);
    };

    const updatePoints = (yearRows: BubbleRow[]) => {
      currentByCode = new Map(yearRows.map(row => [row.code, row]));
      for (const [code, node] of nodes) {
        if (!currentByCode.has(code)) {
          node.anchor.remove();
          nodes.delete(code);
        }
      }

      const sorted = [...yearRows].sort((a, b) => b.population - a.population);
      for (const row of sorted) {
        const color = config.colors[row.region] ?? "#64748b";
        const x = xScale(row.x);
        const y = yScale(metric, metric === "life" ? row.life : row.fertility);
        const r = radius(row.population);
        const href = `${config.base}countries/${row.slug}/`;
        let node = nodes.get(row.code);
        if (!node) {
          const anchor = makeSvgElement<SVGGElement>("g");
          anchor.setAttribute("class", "bubble-point");
          anchor.setAttribute("aria-hidden", "true");
          const circle = makeSvgElement<SVGCircleElement>("circle");
          circle.setAttribute("cx", "0");
          circle.setAttribute("cy", "0");
          circle.setAttribute("fill", color);
          circle.setAttribute("fill-opacity", "0.56");
          circle.setAttribute("stroke", color);
          circle.setAttribute("stroke-width", "1.25");
          anchor.appendChild(circle);
          anchor.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          pointsGroup.appendChild(anchor);

          const code = row.code;
          anchor.addEventListener("pointerenter", event => {
            const current = currentByCode.get(code);
            if (current) showTooltip(current, event);
          });
          anchor.addEventListener("pointermove", event => {
            if (tooltip && !tooltip.hidden) positionTooltip(event);
          });
          anchor.addEventListener("pointerleave", hideTooltip);
          anchor.addEventListener("click", () => {
            window.location.assign(href);
          });
          node = { anchor, circle, href };
          nodes.set(code, node);
        } else {
          node.href = href;
          node.anchor.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        }
        node.circle.setAttribute("r", r.toFixed(1));
        node.circle.setAttribute("fill", color);
        node.circle.setAttribute("stroke", color);
        pointsGroup.appendChild(node.anchor);
      }
    };

    const renderTable = (yearRows: BubbleRow[]) => {
      tableBody.replaceChildren();
      const sorted = [...yearRows].sort((a, b) => b.population - a.population);
      for (const row of sorted) {
        const tr = document.createElement("tr");
        const th = document.createElement("th");
        th.scope = "row";
        const link = document.createElement("a");
        link.href = `${config.base}countries/${row.slug}/`;
        link.textContent = row.name;
        th.appendChild(link);
        tr.appendChild(th);
        for (const text of [
          row.region,
          currencyFormat.format(row.x),
          formatNumber(row.life, 1),
          formatNumber(row.fertility, 2),
          formatCompact(row.population)
        ]) {
          const td = document.createElement("td");
          td.textContent = text;
          tr.appendChild(td);
        }
        tableBody.appendChild(tr);
      }
      if (tableCaption) {
        tableCaption.textContent = `Countries plotted in ${year}, sorted by population. Links open country profiles.`;
      }
      if (detailsSummary) {
        detailsSummary.textContent = `View data table: countries plotted in ${year}`;
      }
    };

    const metricText = () => (metric === "life" ? "life expectancy" : "fertility rate");

    const render = () => {
      const yearRows = rowsByYear.get(year) ?? [];
      updatePoints(yearRows);
      if (titleElement) {
        titleElement.textContent = `Countries by GDP per capita and ${metricText()}, ${year}`;
      }
      if (descElement) {
        descElement.textContent = `Each bubble is a country in ${year}. The horizontal axis shows GDP per capita on a logarithmic scale; the vertical axis shows ${metricText()}. Bubble area represents population, and color represents region. ${yearRows.length} countries are plotted. Use the data table below for exact values and keyboard-accessible country links.`;
      }
      if (yearInput) yearInput.value = String(year);
      if (yearOutput) {
        yearOutput.value = String(year);
        yearOutput.textContent = String(year);
      }
      if (yearLabel) yearLabel.textContent = String(year);
      if (countLabel) countLabel.textContent = String(yearRows.length);
      if (metricLabel) metricLabel.textContent = metric === "life" ? "Life expectancy" : "Fertility rate";
      renderTable(yearRows);
      hideTooltip();
    };

    const updatePlayLabel = () => {
      if (!playButton) return;
      playButton.setAttribute("aria-pressed", String(playing));
      if (playing) {
        playButton.textContent = "Pause animation";
      } else {
        playButton.textContent = year >= (config.years[config.years.length - 1] ?? year) ? "Replay 2014–2024" : "Play 2014–2024";
      }
    };

    const stopPlaying = () => {
      if (playTimer !== null) {
        window.clearInterval(playTimer);
        playTimer = null;
      }
      playing = false;
      updatePlayLabel();
    };

    yearInput?.addEventListener("input", () => {
      stopPlaying();
      const next = Number(yearInput.value);
      if (Number.isFinite(next)) {
        year = Math.min(config.years[config.years.length - 1] ?? next, Math.max(config.years[0] ?? next, next));
        render();
        updatePlayLabel();
      }
    });

    for (const input of metricInputs) {
      input.addEventListener("change", () => {
        if (!input.checked) return;
        metric = input.value === "fertility" ? "fertility" : "life";
        renderGrid();
        render();
      });
    }

    playButton?.addEventListener("click", () => {
      if (playing) {
        stopPlaying();
        return;
      }
      const firstYear = config.years[0] ?? year;
      const lastYear = config.years[config.years.length - 1] ?? year;
      if (year >= lastYear) {
        year = firstYear;
        render();
      }
      playing = true;
      updatePlayLabel();
      playTimer = window.setInterval(() => {
        if (document.hidden) return;
        const index = config.years.indexOf(year);
        const next = config.years[index + 1];
        if (next === undefined) {
          stopPlaying();
          return;
        }
        year = next;
        render();
        if (year >= (config.years[config.years.length - 1] ?? year)) {
          stopPlaying();
        }
      }, 900);
    });

    pointsGroup.replaceChildren();
    nodes.clear();
    renderGrid();
    render();
    updatePlayLabel();
  }
}
