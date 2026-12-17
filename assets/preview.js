(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const baseUrl = new URL("./", window.location.href);

  function resolvePath(path) {
    return new URL(path, baseUrl).href;
  }

  function setHeaderState() {
    const header = $("[data-pv-header]");
    if (!header) return;
    const update = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function initReveal() {
    const items = $$(".pv-reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window) || reduceMotion) {
      items.forEach(item => item.classList.add("is-visible"));
      return;
    }
    document.documentElement.classList.add("pv-anim");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(item => observer.observe(item));
  }

  function initScrollSpy() {
    const links = $$(".pv-nav a[href^='#']");
    if (!links.length) return;
    const sections = links
      .map(link => document.getElementById(link.getAttribute("href").slice(1)))
      .filter(Boolean);
    const update = () => {
      const target = window.scrollY + window.innerHeight * 0.32;
      let current = null;
      sections.forEach(section => {
        if (section.offsetTop <= target) current = section.id;
      });
      links.forEach(link => {
        if (link.getAttribute("href") === `#${current}`) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function initDemo() {
    const root = $("[data-demo]");
    if (!root) return;
    const tabs = $$("[data-demo-tab]", root);
    const stage = $("#demo-panel", root);
    const poster = $("[data-demo-poster]", root);
    const overlay = $("[data-demo-overlay]", root);
    const kicker = $("[data-demo-overlay-kicker]", root);
    const overlayTitle = $("[data-demo-overlay-title]", root);
    const overlayText = $("[data-demo-overlay-text]", root);
    const launchButton = $("[data-demo-launch]", root);
    const frameWrap = $("[data-demo-frame-wrap]", root);
    const urlLabel = $("[data-demo-url]", root);
    const fullscreenLink = $("[data-demo-fullscreen]", root);
    const caption = $("[data-demo-caption]", root);
    if (!tabs.length || !stage || !poster || !overlay || !launchButton || !frameWrap) return;

    let activeIndex = 0;
    let frame = null;
    let timer = null;
    let sequence = 0;

    const formatUrl = href => {
      const url = new URL(href);
      return `${url.host}${url.pathname}${url.search}`;
    };

    const teardownFrame = () => {
      sequence += 1;
      clearTimeout(timer);
      timer = null;
      if (frame) frame.remove();
      frame = null;
      frameWrap.replaceChildren();
      stage.classList.remove("is-live");
    };

    const resetOverlay = tab => {
      overlay.classList.remove("is-loading");
      launchButton.disabled = false;
      launchButton.textContent = "Launch interactive demo";
      kicker.textContent = `Live screen ${tabs.indexOf(tab) + 1} of ${tabs.length}`;
      overlayTitle.textContent = tab.dataset.overlayTitle || tab.dataset.title;
      overlayText.textContent = tab.dataset.overlayText || "";
    };

    const applyTab = index => {
      activeIndex = index;
      const tab = tabs[index];
      const href = resolvePath(tab.dataset.path || "");
      teardownFrame();
      tabs.forEach((item, itemIndex) => {
        const selected = itemIndex === index;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      stage.setAttribute("aria-labelledby", tab.id);
      poster.hidden = false;
      poster.src = tab.dataset.poster;
      poster.alt = tab.dataset.posterAlt || "";
      caption.textContent = tab.dataset.caption || "";
      urlLabel.textContent = formatUrl(href);
      fullscreenLink.href = href;
      resetOverlay(tab);
    };

    const launch = () => {
      const tab = tabs[activeIndex];
      const href = resolvePath(tab.dataset.path || "");
      const token = ++sequence;
      if (frame) frame.remove();
      clearTimeout(timer);
      stage.classList.remove("is-live");
      overlayTitle.textContent = tab.dataset.overlayTitle || tab.dataset.title;
      overlayText.textContent = tab.dataset.overlayText || "";
      overlay.classList.add("is-loading");
      launchButton.disabled = true;
      launchButton.textContent = "Loading live page…";
      frame = document.createElement("iframe");
      frame.title = `${tab.dataset.title} — live World Data Atlas screen`;
      frame.src = href;
      frameWrap.replaceChildren(frame);
      const succeed = () => {
        if (token !== sequence) return;
        clearTimeout(timer);
        overlay.classList.remove("is-loading");
        launchButton.disabled = false;
        launchButton.textContent = "Launch interactive demo";
        stage.classList.add("is-live");
      };
      const fail = () => {
        if (token !== sequence) return;
        clearTimeout(timer);
        overlay.classList.remove("is-loading");
        launchButton.disabled = false;
        launchButton.textContent = "Retry live demo";
        overlayTitle.textContent = "This screen could not load in the frame";
        overlayText.textContent = "Open it full screen instead, or retry the live demo.";
      };
      frame.addEventListener("load", succeed, { once: true });
      frame.addEventListener("error", fail, { once: true });
      timer = setTimeout(() => {
        if (token !== sequence || stage.classList.contains("is-live")) return;
        overlay.classList.remove("is-loading");
        launchButton.disabled = false;
        launchButton.textContent = "Retry live demo";
        overlayText.textContent = "The live frame is taking longer than expected. Retry, or open the screen full screen.";
      }, 12000);
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => {
        if (index === activeIndex && !frame) return;
        if (index !== activeIndex) applyTab(index);
      });
      tab.addEventListener("keydown", event => {
        let next = null;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        if (next === null) return;
        event.preventDefault();
        applyTab(next);
        tabs[next].focus();
      });
    });

    launchButton.addEventListener("click", launch);
    poster.addEventListener("error", () => {
      poster.hidden = true;
    });
    applyTab(0);
  }

  function loadEngine() {
    if (window.Atlas3D) return Promise.resolve(window.Atlas3D);
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = resolvePath("assets/atlas-3d.js");
      script.async = true;
      script.onload = () => {
        if (window.Atlas3D) resolve(window.Atlas3D);
        else reject(new Error("3D engine did not register"));
      };
      script.onerror = () => reject(new Error("3D engine failed to load"));
      document.head.append(script);
    });
  }

  function initMission() {
    const root = $("#mission") || $("[data-mission]");
    if (!root) return;
    const canvas = $("#mission-canvas", root);
    const frame = $("[data-mission-shell]", root);
    const labels = $("[data-mission-labels]", root);
    const fallback = $("[data-mission-fallback]", root);
    const progressHud = $("[data-mission-progress-hud]", root);
    const pauseButton = $("[data-mission-pause]", root);
    const resetViewButton = $("[data-mission-reset-view]", root);
    const restartButton = $("[data-mission-restart]", root);
    const caption = $("[data-mission-caption]", root);
    const status = $("[data-mission-status]", root);
    const card = $("[data-mission-card]", root);
    const step = $("[data-mission-step]", root);
    const theme = $("[data-mission-theme]", root);
    const question = $("[data-mission-question]", root);
    const context = $("[data-mission-context]", root);
    const optionsEl = $("[data-mission-options]", root);
    const feedback = $("[data-mission-feedback]", root);
    const scoreEl = $("[data-mission-score]", root);
    const nextButton = $("[data-mission-next]", root);
    const donePanel = $("[data-mission-done]", root);
    const doneRestart = $("[data-mission-restart-done]", root);
    const nodeButtons = $$("[data-mission-node]", root);
    if (!canvas || !frame || !card || !question || !optionsEl || !feedback) return;

    const HUBS = [
      { id: "hub-population", name: "Population", short: "Population", lat: 14, lon: -42, color: "#67d5bf" },
      { id: "hub-economy", name: "Economy", short: "Economy", lat: 38, lon: 70, color: "#d8b968" },
      { id: "hub-health", name: "Health", short: "Health", lat: -5, lon: 15, color: "#7bb5e8" },
      { id: "hub-education", name: "Education", short: "Education", lat: 42, lon: -105, color: "#c7a6f0" },
      { id: "hub-environment", name: "Environment", short: "Environment", lat: -32, lon: -65, color: "#8fd67b" },
      { id: "hub-connectivity", name: "Connectivity", short: "Connectivity", lat: 8, lon: 125, color: "#e89a6b" }
    ];
    const hubById = new Map(HUBS.map(hub => [hub.id, hub]));

    const fallbackFacts = {
      usPop: "341.8 million people in 2025",
      usLife: "78.9 years in 2024",
      usGdp: "$30.8 trillion in 2025",
      usGdpPc: "$90,027 in 2025",
      usCo2: "104.3 metric tons per person in 2020",
      cnCo2: "62.0 metric tons per person in 2020",
      usForest: "33.8% of land area in 2024",
      cnForest: "24.0% of land area in 2024",
      usInternet: "94.7% in 2024",
      cnInternet: "91.8% in 2025",
      usEduSpend: "6.9% of GDP in 2022",
      cnEduSpend: "4.0% of GDP in 2024",
      olderCount: "174"
    };

    const buildFacts = data => {
      const facts = { ...fallbackFacts };
      if (!data || !data.latest || typeof data.latest !== "object") return facts;
      const latest = data.latest;
      const get = (code, iso) => {
        const series = latest[code];
        const pair = series && series[iso];
        return Array.isArray(pair) && typeof pair[1] === "number" ? pair : null;
      };
      const pop = get("SP.POP.TOTL", "USA");
      const life = get("SP.DYN.LE00.IN", "USA");
      const gdp = get("NY.GDP.MKTP.CD", "USA");
      const gdpPc = get("NY.GDP.PCAP.CD", "USA");
      const usCo2 = get("EN.ATM.CO2E.PC", "USA");
      const cnCo2 = get("EN.ATM.CO2E.PC", "CHN");
      const usForest = get("AG.LND.FRST.ZS", "USA");
      const cnForest = get("AG.LND.FRST.ZS", "CHN");
      const usInternet = get("IT.NET.USER.ZS", "USA");
      const cnInternet = get("IT.NET.USER.ZS", "CHN");
      const usEdu = get("SE.XPD.TOTL.GD.ZS", "USA");
      const cnEdu = get("SE.XPD.TOTL.GD.ZS", "CHN");
      const money = (pair, perPerson) => {
        if (!pair) return null;
        const value = pair[1];
        if (perPerson) return `$${Math.round(value).toLocaleString("en-US")} in ${pair[0]}`;
        return `$${(value / 1e12).toFixed(1)} trillion in ${pair[0]}`;
      };
      if (pop) {
        const amount = pop[1] >= 1e9 ? `${(pop[1] / 1e9).toFixed(1)} billion people` : `${(pop[1] / 1e6).toFixed(1)} million people`;
        facts.usPop = `${amount} in ${pop[0]}`;
      }
      if (life) facts.usLife = `${life[1].toFixed(1)} years in ${life[0]}`;
      if (gdp) facts.usGdp = money(gdp, false);
      if (gdpPc) facts.usGdpPc = money(gdpPc, true);
      if (usCo2) facts.usCo2 = `${usCo2[1].toFixed(1)} metric tons per person in ${usCo2[0]}`;
      if (cnCo2) facts.cnCo2 = `${cnCo2[1].toFixed(1)} metric tons per person in ${cnCo2[0]}`;
      if (usForest) facts.usForest = `${usForest[1].toFixed(1)}% of land area in ${usForest[0]}`;
      if (cnForest) facts.cnForest = `${cnForest[1].toFixed(1)}% of land area in ${cnForest[0]}`;
      if (usInternet) facts.usInternet = `${usInternet[1].toFixed(1)}% in ${usInternet[0]}`;
      if (cnInternet) facts.cnInternet = `${cnInternet[1].toFixed(1)}% in ${cnInternet[0]}`;
      if (usEdu) facts.usEduSpend = `${usEdu[1].toFixed(1)}% of GDP in ${usEdu[0]}`;
      if (cnEdu) facts.cnEduSpend = `${cnEdu[1].toFixed(1)}% of GDP in ${cnEdu[0]}`;
      let older = 0;
      Object.values(latest).forEach(series => {
        if (!series || typeof series !== "object") return;
        Object.values(series).forEach(pair => {
          if (Array.isArray(pair) && typeof pair[0] === "number" && pair[0] < 2014) older += 1;
        });
      });
      if (older > 0) facts.olderCount = String(older);
      return facts;
    };

    const buildMissions = facts => [
      {
        id: "total-vs-rate",
        label: "Total vs rate",
        hub: "hub-population",
        lat: 28,
        lon: -22,
        color: "#67d5bf",
        description: "Counts and averages answer different questions — read the unit before you compare.",
        question: "The United States has " + facts.usPop + " and a life expectancy of " + facts.usLife + ". Which reading is correct?",
        context: "Population is a headcount; life expectancy is an average number of years per person. The two numbers answer different questions.",
        options: [
          "Life expectancy is a rate, so it can be added to GDP.",
          "One is a headcount in people and the other is an average in years — they cannot be ranked as if they share a unit.",
          "Both are percentages of the world total.",
          "Both count people."
        ],
        answer: 1,
        hint: "Look at the units: people versus years.",
        explanation: "Units come first. A count (people) and a period average (years) need different charts, different aggregates and different sentences."
      },
      {
        id: "nominal-vs-per-person",
        label: "Nominal vs per person",
        hub: "hub-economy",
        lat: 55,
        lon: 55,
        color: "#d8b968",
        description: "Totals scale with population size; per-person figures make fairer cross-country comparisons.",
        question: "Why show GDP per person when you already know total GDP?",
        context: "United States, latest available: total GDP is " + facts.usGdp + "; GDP per person is " + facts.usGdpPc + ". Total GDP grows with population size.",
        options: [
          "GDP per person adjusts for population size, making countries of different sizes easier to compare.",
          "GDP per person removes inflation from the total.",
          "GDP per person is total GDP divided by land area.",
          "It measures how much government spends per resident."
        ],
        answer: 0,
        hint: "Divide total GDP by the number of residents — what does that change?",
        explanation: "Total GDP reflects the size of an economy; GDP per person reflects average output per resident. Use both — a big total with a small per-person figure tells a different story from the reverse."
      },
      {
        id: "latest-year",
        label: "Latest year",
        hub: "hub-health",
        lat: 14,
        lon: 48,
        color: "#7bb5e8",
        description: "Every value carries its own year; never present an older value as current.",
        question: "One indicator's latest value is from 2020 and another's is from 2024. What should you do before comparing?",
        context: "CO₂ per person for the United States is " + facts.usCo2 + ", while forest area is " + facts.usForest + ". Across the atlas, " + facts.olderCount + " latest values are older than 2014.",
        options: [
          "Treat the older value as if it were from 2024.",
          "Drop the older indicator from the analysis.",
          "Keep each value's year visible and compare like-for-like years where possible.",
          "Average the two years into one date."
        ],
        answer: 2,
        hint: "Which part of each value tells you when it is true?",
        explanation: "Every value carries the year it describes. Label it, avoid ranking stale values as current, and compare the same year when the data allow."
      },
      {
        id: "missing-not-zero",
        label: "Missing is not zero",
        hub: "hub-education",
        lat: 25,
        lon: -90,
        color: "#c7a6f0",
        description: "A missing value means not reported — never zero and never borrowed from a neighbour.",
        question: "An education indicator has no reported value for a country. What should a chart show?",
        context: "Education spending is " + facts.usEduSpend + " for the United States and " + facts.cnEduSpend + " for China, but some countries have no latest value at all. Missing means not reported.",
        options: [
          "Zero, so the country stays in the ranking.",
          "A blank or a clear 'not reported' marker — never zero.",
          "The world average.",
          "The previous country's value."
        ],
        answer: 1,
        hint: "A blank is absent information, not an observed zero.",
        explanation: "Missing data is not evidence of zero. Turning a gap into zero invents a fact and distorts averages, rankings and conclusions."
      },
      {
        id: "correlation-cause",
        label: "Correlation is not cause",
        hub: "hub-environment",
        lat: -48,
        lon: -30,
        color: "#8fd67b",
        description: "Two indicators moving together is a correlation, not proof of cause.",
        question: "Country A emits more CO₂ per person and also has more forest cover. What can you conclude?",
        context: "CO₂ per person: " + facts.usCo2 + " for the United States and " + facts.cnCo2 + " for China. Forest area: " + facts.usForest + " for the United States and " + facts.cnForest + " for China.",
        options: [
          "Forests cause higher emissions.",
          "Higher emissions cause countries to plant more forests.",
          "Nothing about cause and effect yet — both may reflect income, industry, land area or history.",
          "The two indicators must use the same units."
        ],
        answer: 2,
        hint: "Moving together is not the same as one causing the other.",
        explanation: "Two indicators moving together describe a correlation. Causal claims need a mechanism, time ordering and evidence against alternative explanations."
      },
      {
        id: "aggregate-method",
        label: "Aggregate method",
        hub: "hub-connectivity",
        lat: 28,
        lon: 110,
        color: "#e89a6b",
        description: "Match the aggregate to the measure: sum counts, weight rates, read the method.",
        question: "How should a world figure for internet users be aggregated from country values?",
        context: "Internet users is a share of population (" + facts.usInternet + " in the United States; " + facts.cnInternet + " in China). A simple average of countries gives a tiny state the same weight as a huge one.",
        options: [
          "Add every country's percentage together.",
          "Take a simple unweighted average across countries.",
          "Take the median country value.",
          "Use a population-weighted average of the country shares."
        ],
        answer: 3,
        hint: "Should a country of 1 million weigh the same as a country of 1 billion?",
        explanation: "Counts such as total population are summed. Shares and rates are population-weighted. Some indicators, like forest area share, are shown as a median across countries instead — the method travels with the data."
      },
      {
        id: "same-year-same-world",
        label: "Same year, same world",
        hub: "hub-connectivity",
        lat: -15,
        lon: 135,
        color: "#e89a6b",
        description: "Latest is not the same as same-year; align time before aligning rankings.",
        question: "Two countries' latest internet-use values come from different years. What is the fairest comparison?",
        context: "Latest available: United States " + facts.usInternet + " and China " + facts.cnInternet + ". Each value's year is stored alongside it.",
        options: [
          "Compare them while showing both years, and use the same year if you need a strict like-for-like.",
          "Assume both values describe 2025.",
          "Compare them without mentioning years because both are 'latest'.",
          "Delete the older country from the chart."
        ],
        answer: 0,
        hint: "'Latest' is not a year — check the year label.",
        explanation: "'Latest' does not mean 'same year'. A fair comparison keeps the year in view, uses a shared year when possible, and states the gap plainly when it is not."
      },
      {
        id: "cite-source",
        label: "Cite your source",
        hub: "hub-education",
        lat: 62,
        lon: -120,
        color: "#c7a6f0",
        description: "Name the source, indicator code, year, snapshot and license so anyone can check you.",
        question: "Which note makes a chart defensible in a board memo?",
        context: "The atlas publishes indicator code, source, unit, year, snapshot and license for every series — for example IT.NET.USER.ZS, World Bank WDI, CC BY 4.0.",
        options: [
          "Source: the internet.",
          "Source: World Bank WDI, indicator IT.NET.USER.ZS, value year, snapshot date, CC BY 4.0.",
          "Source: internal analysis.",
          "No note needed if the chart looks clean."
        ],
        answer: 1,
        hint: "A reader should be able to find the exact same series.",
        explanation: "A source note should let a reader find the same series, understand its unit and year, and know how it may be reused. The atlas puts this metadata on every page and in its datapackage."
      }
    ];

    const STORAGE_KEY = "wda-preview-mission-v1";
    const fetchFacts = fetch(resolvePath("data/compare.json"))
      .then(response => (response.ok ? response.json() : null))
      .catch(() => null);
    const timeout = new Promise(resolve => setTimeout(() => resolve(null), 2500));

    let api = null;
    let missionList = [];
    let missionIndex = new Map();
    let completed = new Set();
    let firstTry = 0;
    let currentMission = null;
    let answered = false;
    let wrongThisMission = false;
    let missionReady = false;

    const save = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ completed: Array.from(completed), firstTry }));
      } catch (error) {
        void error;
      }
    };

    const announce = message => {
      if (status) status.textContent = message;
    };

    const setCaption = message => {
      if (caption) caption.textContent = message;
    };

    const updatePauseLabel = () => {
      if (!pauseButton) return;
      if (!api) {
        pauseButton.textContent = "Pause 3D";
        return;
      }
      pauseButton.textContent = api.isPaused() ? "Play 3D" : "Pause 3D";
    };

    const showFallback = () => {
      frame.classList.add("is-fallback");
      if (fallback) fallback.hidden = false;
      if (pauseButton) pauseButton.disabled = true;
      if (resetViewButton) resetViewButton.disabled = true;
    };

    const hideFallback = () => {
      frame.classList.remove("is-fallback");
      if (fallback) fallback.hidden = true;
      if (pauseButton) pauseButton.disabled = false;
      if (resetViewButton) resetViewButton.disabled = false;
    };

    const buildNodes = completedSet => {
      const nodes = [];
      HUBS.forEach(hub => {
        nodes.push({
          id: hub.id,
          label: hub.short,
          lat: hub.lat,
          lon: hub.lon,
          radius: 1.28,
          color: hub.color,
          size: 20,
          showLabel: true,
          active: true,
          interactive: true,
          locked: false,
          data: { type: "hub", hubId: hub.id }
        });
      });
      missionList.forEach(mission => {
        const done = completedSet.has(mission.id);
        nodes.push({
          id: mission.id,
          label: mission.label,
          lat: mission.lat,
          lon: mission.lon,
          radius: 1.39,
          color: mission.color,
          size: done ? 23 : 17,
          showLabel: done,
          active: done,
          interactive: true,
          locked: !done,
          data: { type: "concept", missionId: mission.id }
        });
      });
      return nodes;
    };

    const buildLinks = completedSet => {
      const links = missionList
        .filter(mission => completedSet.has(mission.id))
        .map(mission => [mission.id, mission.hub]);
      if (completedSet.size === missionList.length && missionList.length) {
        links.push(
          ["total-vs-rate", "aggregate-method"],
          ["latest-year", "same-year-same-world"],
          ["missing-not-zero", "cite-source"],
          ["correlation-cause", "nominal-vs-per-person"]
        );
      }
      return links;
    };

    const updateHud = () => {
      if (progressHud) progressHud.textContent = `${completed.size} / ${missionList.length} nodes`;
    };

    const updateNodeChips = selectedId => {
      nodeButtons.forEach(button => {
        const id = button.dataset.missionNode;
        const awake = completed.has(id);
        button.disabled = !awake;
        button.classList.toggle("is-awake", awake);
        button.setAttribute("aria-pressed", String(Boolean(selectedId && selectedId === id)));
      });
    };

    const handleBeaconSelect = node => {
      if (!node) return;
      const data = node.data || {};
      if (data.type === "hub") {
        const hub = hubById.get(data.hubId || node.id);
        if (!hub) return;
        const related = missionList.filter(mission => mission.hub === hub.id);
        const count = related.filter(mission => completed.has(mission.id)).length;
        setCaption(`${hub.name} hub: ${count} of ${related.length} concept${related.length === 1 ? "" : "s"} connected. Choose an unlocked concept to inspect it.`);
        updateNodeChips(null);
        if (api) api.setSelected(node.id);
        return;
      }
      if (data.type !== "concept") return;
      const mission = missionIndex.get(data.missionId);
      if (!mission) return;
      const hub = hubById.get(mission.hub);
      if (completed.has(mission.id)) {
        setCaption(`${mission.label} → ${hub.name}: ${mission.description}`);
        updateNodeChips(mission.id);
        if (api) api.setSelected(mission.id);
      } else {
        setCaption(`${mission.label} is locked. Answer mission ${missionList.indexOf(mission) + 1} to wake it and link it to the ${hub.name} hub.`);
        updateNodeChips(null);
      }
    };

    const syncNetwork = () => {
      updateHud();
      updateNodeChips(null);
      if (!api) return;
      api.setNodes(buildNodes(completed));
      api.setLinks(buildLinks(completed));
    };

    const clearFeedback = () => {
      feedback.hidden = true;
      feedback.innerHTML = "";
      feedback.className = "pv-feedback";
    };

    const setFeedback = (wrong, heading, body) => {
      feedback.innerHTML = "";
      feedback.className = wrong ? "pv-feedback is-wrong" : "pv-feedback";
      const strong = document.createElement("strong");
      strong.textContent = heading;
      const paragraph = document.createElement("span");
      paragraph.textContent = body;
      feedback.append(strong, paragraph);
      feedback.hidden = false;
    };

    const focusWithoutScroll = element => {
      if (!element) return;
      try {
        element.focus({ preventScroll: true });
      } catch (error) {
        element.focus();
      }
    };

    const showCurrentMission = focusFirstOption => {
      const allDone = completed.size === missionList.length;
      if (donePanel) donePanel.hidden = !allDone;
      card.hidden = allDone;
      if (allDone) {
        clearFeedback();
        if (nextButton) nextButton.hidden = true;
        const doneHeading = donePanel && donePanel.querySelector("h3");
        if (doneHeading) {
          doneHeading.setAttribute("tabindex", "-1");
          focusWithoutScroll(doneHeading);
        }
        announce("Network complete. All eight concepts are connected.");
        return;
      }
      const nextMission = missionList.find(mission => !completed.has(mission.id));
      currentMission = nextMission;
      answered = false;
      wrongThisMission = false;
      clearFeedback();
      if (nextButton) nextButton.hidden = true;
      const hub = hubById.get(nextMission.hub);
      if (step) step.textContent = `Mission ${missionList.indexOf(nextMission) + 1} of ${missionList.length}`;
      if (theme) theme.textContent = hub.name;
      question.textContent = nextMission.question;
      if (context) context.textContent = nextMission.context;
      optionsEl.replaceChildren();
      nextMission.options.forEach((optionText, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pv-option";
        const key = document.createElement("span");
        key.className = "pv-option-key";
        key.setAttribute("aria-hidden", "true");
        key.textContent = String.fromCharCode(65 + index);
        const text = document.createElement("span");
        text.textContent = optionText;
        button.append(key, text);
        button.addEventListener("click", () => answerMission(index));
        optionsEl.append(button);
      });
      if (scoreEl) scoreEl.textContent = `${firstTry} correct on first try`;
      updateHud();
      updateNodeChips(null);
      announce(`Mission ${missionList.indexOf(nextMission) + 1} of ${missionList.length}. ${nextMission.label}. ${nextMission.question}`);
      if (focusFirstOption) focusWithoutScroll(optionsEl.querySelector(".pv-option"));
    };

    const answerMission = index => {
      if (!currentMission || answered) return;
      const mission = currentMission;
      const buttons = $$(".pv-option", optionsEl);
      const correct = index === mission.answer;
      if (correct) {
        answered = true;
        buttons.forEach(button => {
          button.disabled = true;
        });
        if (buttons[index]) buttons[index].classList.add("is-correct");
        if (!wrongThisMission) firstTry += 1;
        const wasNew = !completed.has(mission.id);
        completed.add(mission.id);
        save();
        setFeedback(false, "Correct — connection made.", mission.explanation);
        if (nextButton) {
          nextButton.hidden = false;
          nextButton.textContent = completed.size === missionList.length ? "Finish mission →" : "Next mission →";
        }
        if (scoreEl) scoreEl.textContent = `${firstTry} correct on first try`;
        updateNodeChips(mission.id);
        setCaption(`${mission.label} → ${hubById.get(mission.hub).name}: ${mission.description}`);
        if (api) {
          api.setNodes(buildNodes(completed));
          api.setLinks(buildLinks(completed));
          api.focus(mission.id);
          api.setSelected(mission.id);
        }
        updateHud();
        announce(`Correct. ${mission.label} unlocked. ${mission.explanation}`);
        focusWithoutScroll(feedback);
        if (wasNew) {
          const hub = hubById.get(mission.hub);
          if (hub) setCaption(`${mission.label} → ${hub.name}: ${mission.description}`);
        }
      } else {
        wrongThisMission = true;
        if (buttons[index]) {
          buttons[index].classList.add("is-wrong");
          buttons[index].disabled = true;
        }
        setFeedback(true, "Not quite — try again.", mission.hint);
        announce(`Not quite. ${mission.hint}`);
        focusWithoutScroll(feedback);
      }
    };

    const restartMission = () => {
      completed = new Set();
      firstTry = 0;
      answered = false;
      wrongThisMission = false;
      currentMission = null;
      save();
      if (api) {
        api.setNodes(buildNodes(completed));
        api.setLinks([]);
        api.setSelected(null);
        api.resetView();
      }
      setCaption("Mission restarted. Each correct answer wakes a concept and grows a link to its theme hub.");
      showCurrentMission(true);
    };

    if (nextButton) {
      nextButton.addEventListener("click", () => {
        showCurrentMission(true);
      });
    }
    if (restartButton) restartButton.addEventListener("click", restartMission);
    if (doneRestart) doneRestart.addEventListener("click", restartMission);
    if (pauseButton) {
      pauseButton.addEventListener("click", () => {
        if (!api) return;
        api.setPaused(!api.isPaused());
        updatePauseLabel();
      });
    }
    if (resetViewButton) {
      resetViewButton.addEventListener("click", () => {
        if (!api) return;
        api.setSelected(null);
        api.resetView();
        updateNodeChips(null);
        setCaption("View reset. Rotate the globe or select an unlocked concept to inspect it.");
      });
    }
    frame.addEventListener("atl3d:pausechange", updatePauseLabel);
    nodeButtons.forEach(button => {
      button.addEventListener("click", () => {
        if (button.disabled) return;
        const id = button.dataset.missionNode;
        const mission = missionIndex.get(id);
        if (!mission || !completed.has(id)) return;
        if (api) {
          api.focus(id);
          api.setSelected(id);
        }
        handleBeaconSelect({ id, data: { type: "concept", missionId: id } });
      });
    });

    (async () => {
      const data = await Promise.race([fetchFacts, timeout]);
      const facts = buildFacts(data);
      missionList = buildMissions(facts);
      missionIndex = new Map(missionList.map(mission => [mission.id, mission]));
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
        if (saved && Array.isArray(saved.completed)) {
          completed = new Set(saved.completed.filter(id => missionIndex.has(id)));
          if (Number.isInteger(saved.firstTry)) firstTry = Math.min(Math.max(saved.firstTry, 0), completed.size);
        }
      } catch (error) {
        void error;
      }
      missionReady = true;
      currentMission = missionList.find(mission => !completed.has(mission.id)) || null;
      syncNetwork();
      showCurrentMission(false);
      if (completed.size) {
        announce(`Welcome back. ${completed.size} of ${missionList.length} concepts restored.`);
      }

      if (canvas && labels) {
        try {
          const engine = await loadEngine();
          api = engine.createGlobe(canvas, {
            nodes: buildNodes(completed),
            links: buildLinks(completed),
            labelContainer: labels,
            respectReducedMotion: true,
            autoRotateSpeed: 0.035,
            onSelect: node => handleBeaconSelect(node),
            onFallback: () => showFallback(),
            onReady: () => {
              hideFallback();
              updatePauseLabel();
            }
          });
          const debug = api && api.getDebugState ? api.getDebugState() : null;
          if (debug && debug.mode === "fallback") {
            showFallback();
          } else {
            frame.classList.add("is-ready");
            hideFallback();
            updatePauseLabel();
          }
        } catch (error) {
          void error;
          api = null;
          showFallback();
        }
      } else {
        showFallback();
      }
    })();
  }

  const ACADEMY = [
    {
      level: "Foundations",
      note: "Start here: the basics every reader needs.",
      question: "What does WDI stand for?",
      options: ["World Development Indicators", "World Data Index", "World Demographic Inventory", "Weighted Development Index"],
      answer: 0,
      explanation: "The World Bank's World Development Indicators is the source for every series in the atlas. Each indicator page links to its exact code, definition and source."
    },
    {
      level: "Foundations",
      note: "Start here: the basics every reader needs.",
      question: "A country has no value for an indicator. Which replacement is acceptable?",
      options: ["Zero", "The world average", "Leave it missing and label it 'not reported'", "Copy the previous year's value forward"],
      answer: 2,
      explanation: "Missing data is not evidence of zero. Copying or averaging it in would invent a number that was never observed."
    },
    {
      level: "Foundations",
      note: "Start here: the basics every reader needs.",
      question: "What does 'per capita' mean?",
      options: ["For every square kilometre", "Per person", "Per household", "Adjusted for inflation"],
      answer: 1,
      explanation: "Per capita divides a total by population. GDP per capita is total GDP per resident, and CO₂ per capita is emissions per resident."
    },
    {
      level: "Foundations",
      note: "Start here: the basics every reader needs.",
      question: "What is the first thing to check before comparing two indicators?",
      options: ["Chart colours", "Units and definitions", "Alphabetical order", "Number of decimal places"],
      answer: 1,
      explanation: "Units and definitions tell you what is counted and how. Comparing a count with a rate, or two differently defined series, produces false conclusions."
    },
    {
      level: "Analysis",
      note: "Now compare carefully: aggregation, time and coverage.",
      question: "How should a rate such as internet users be aggregated into a world figure?",
      options: ["A simple average of country rates", "The sum of country rates", "A population-weighted average", "The highest country value"],
      answer: 2,
      explanation: "Rates describe shares of people, so larger populations should count more. The atlas records the method for each indicator: sum for counts, weighted average for most rates, median for forest area."
    },
    {
      level: "Analysis",
      note: "Now compare carefully: aggregation, time and coverage.",
      question: "One country's latest value is from 2018 and another's is from 2024. What is the most honest action?",
      options: ["Present both as 2024 values", "Label both years and compare like-for-like years where possible", "Drop the indicator", "Average the years"],
      answer: 1,
      explanation: "Time is part of the value. 'Latest' is not 'same year'; showing the year prevents stale numbers from being read as current."
    },
    {
      level: "Analysis",
      note: "Now compare carefully: aggregation, time and coverage.",
      question: "A bar chart's vertical axis starts at 80 instead of 0. What is the main risk?",
      options: ["Small differences look much larger than they are", "The data becomes inaccurate", "The chart becomes unreadable", "Nothing changes at all"],
      answer: 0,
      explanation: "A non-zero baseline exaggerates visual differences. It can be reasonable for rates or indices, but it must be labelled and read with care."
    },
    {
      level: "Analysis",
      note: "Now compare carefully: aggregation, time and coverage.",
      question: "Why does indicator coverage, for example 191 of 217 economies, matter?",
      options: ["It only affects page load speed", "It tells you which economies are absent and could bias the picture", "It proves the data is wrong", "It is only relevant to downloads"],
      answer: 1,
      explanation: "Coverage tells you whose data is present. A ranking or world average is only as representative as the countries it includes."
    },
    {
      level: "Strategy",
      note: "Final step: turn evidence into advice you can defend.",
      question: "Country A has higher total GDP than Country B. What is the strongest follow-up question?",
      options: ["Which country has the larger population and what is GDP per person?", "Which country has more letters in its name?", "Can we hide Country B from the chart?", "Which flag looks better in the slide?"],
      answer: 0,
      explanation: "Total GDP reflects the size of the economy as well as output per person. Pairing it with GDP per person and population separates scale from living standards."
    },
    {
      level: "Strategy",
      note: "Final step: turn evidence into advice you can defend.",
      question: "Two indicators rise together over ten years. Which statement is justified?",
      options: ["One causes the other", "They are correlated, but a third factor or coincidence could explain it", "Both indicators must be wrong", "The relationship will continue forever"],
      answer: 1,
      explanation: "Correlation is a clue, not a verdict. Causal claims need a mechanism, correct timing and evidence against alternative explanations."
    },
    {
      level: "Strategy",
      note: "Final step: turn evidence into advice you can defend.",
      question: "Which source note is strongest for an executive chart?",
      options: ["Source: World Bank WDI, indicator NY.GDP.PCAP.CD, 2025 value, snapshot date, CC BY 4.0", "Source: dashboard", "Source: widely known", "Source: internal"],
      answer: 0,
      explanation: "A strong note lets a reader find the exact code, year and license. It makes the chart auditable and reusable."
    },
    {
      level: "Strategy",
      note: "Final step: turn evidence into advice you can defend.",
      question: "You have three minutes with a new dataset before a meeting. What is the best first move?",
      options: ["Build a colourful dashboard", "Pick the biggest number and present it", "Check definitions, units, years and coverage before drawing conclusions", "Remove countries with missing data without noting it"],
      answer: 2,
      explanation: "Definitions, units, years and coverage determine whether any comparison is valid. Two minutes of checking prevents an hour of defending a misleading chart."
    }
  ];

  function initQuiz() {
    const quiz = $("[data-quiz]");
    if (!quiz) return;
    const levelEl = $("[data-quiz-level]", quiz);
    const progressEl = $("[data-quiz-progress]", quiz);
    const scoreEl = $("[data-quiz-score]", quiz);
    const bar = $("[data-quiz-bar]", quiz);
    const barFill = $("[data-quiz-bar-fill]", quiz);
    const levelNote = $("[data-quiz-level-note]", quiz);
    const questionEl = $("[data-quiz-question]", quiz);
    const optionsEl = $("[data-quiz-options]", quiz);
    const feedbackEl = $("[data-quiz-feedback]", quiz);
    const hintEl = $("[data-quiz-hint]", quiz);
    const nextButton = $("[data-quiz-next]", quiz);
    const body = $("[data-quiz-body]", quiz);
    const result = $("[data-quiz-result]", quiz);
    const resultTitle = $("[data-quiz-result-title]", quiz);
    const resultText = $("[data-quiz-result-text]", quiz);
    const restartButton = $("[data-quiz-restart]", quiz);
    const status = $("[data-quiz-status]", quiz);
    if (!questionEl || !optionsEl || !feedbackEl || !nextButton || !body || !result) return;

    let index = 0;
    let score = 0;
    let answered = false;

    const setProgress = count => {
      const pct = Math.round((count / ACADEMY.length) * 100);
      if (bar) bar.setAttribute("aria-valuenow", String(count));
      if (barFill) barFill.style.width = `${pct}%`;
    };

    const announce = message => {
      if (status) status.textContent = message;
    };

    const focusWithoutScroll = element => {
      if (!element) return;
      try {
        element.focus({ preventScroll: true });
      } catch (error) {
        element.focus();
      }
    };

    const renderQuestion = focusOption => {
      const item = ACADEMY[index];
      if (!item) return;
      answered = false;
      feedbackEl.hidden = true;
      feedbackEl.innerHTML = "";
      feedbackEl.className = "pv-feedback";
      if (levelEl) levelEl.textContent = item.level;
      if (progressEl) progressEl.textContent = `Question ${index + 1} of ${ACADEMY.length}`;
      if (levelNote) levelNote.textContent = item.note;
      questionEl.textContent = item.question;
      if (hintEl) hintEl.textContent = "Choose one answer.";
      nextButton.hidden = true;
      optionsEl.replaceChildren();
      item.options.forEach((optionText, optionIndex) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pv-option";
        const key = document.createElement("span");
        key.className = "pv-option-key";
        key.setAttribute("aria-hidden", "true");
        key.textContent = String.fromCharCode(65 + optionIndex);
        const text = document.createElement("span");
        text.textContent = optionText;
        button.append(key, text);
        button.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          const buttons = $$(".pv-option", optionsEl);
          buttons.forEach(choice => {
            choice.disabled = true;
          });
          const correct = optionIndex === item.answer;
          if (correct) score += 1;
          buttons[item.answer]?.classList.add("is-correct");
          if (!correct) buttons[optionIndex]?.classList.add("is-wrong");
          if (scoreEl) scoreEl.textContent = String(score);
          setProgress(index + 1);
          feedbackEl.className = correct ? "pv-feedback" : "pv-feedback is-wrong";
          feedbackEl.innerHTML = "";
          const heading = document.createElement("strong");
          heading.textContent = correct ? "Correct." : "Not quite.";
          const explanation = document.createElement("span");
          explanation.textContent = item.explanation;
          feedbackEl.append(heading, explanation);
          feedbackEl.hidden = false;
          if (hintEl) hintEl.textContent = "Read the explanation, then continue.";
          nextButton.hidden = false;
          nextButton.textContent = index === ACADEMY.length - 1 ? "See my result →" : "Next question →";
          announce(correct ? `Correct. ${item.explanation}` : `Not quite. ${item.explanation}`);
          focusWithoutScroll(feedbackEl);
        });
        optionsEl.append(button);
      });
      setProgress(index);
      if (focusOption) focusWithoutScroll(optionsEl.querySelector(".pv-option"));
    };

    const showResult = () => {
      body.hidden = true;
      result.hidden = false;
      setProgress(ACADEMY.length);
      if (progressEl) progressEl.textContent = `${ACADEMY.length} of ${ACADEMY.length}`;
      if (scoreEl) scoreEl.textContent = String(score);
      let title = "";
      let text = "";
      if (score === ACADEMY.length) {
        title = "Atlas-level data leader";
        text = "A perfect run. You can source, compare, aggregate and defend a number end to end. Share the Academy with a colleague and see if they can match it.";
      } else if (score >= 9) {
        title = "Evidence-led strategist";
        text = "Strong judgment. You spot unit, year and coverage traps. Revisit the questions you missed and you are ready to brief a decision-maker.";
      } else if (score >= 5) {
        title = "Data-aware analyst";
        text = "You have the core habits. Pay close attention to aggregation, coverage and source notes, then take the quiz again to reach strategist level.";
      } else {
        title = "Curious beginner";
        text = "A solid start. Replay the 3D mission and read the beginner material on the live site — units, years and missing values come first. Then try again.";
      }
      if (resultTitle) resultTitle.textContent = title;
      if (resultText) resultText.textContent = text;
      resultTitle?.setAttribute("tabindex", "-1");
      focusWithoutScroll(resultTitle);
      announce(`Academy complete. ${score} of ${ACADEMY.length} correct. ${title}. ${text}`);
    };

    nextButton.addEventListener("click", () => {
      index += 1;
      if (index >= ACADEMY.length) showResult();
      else renderQuestion(true);
    });

    const restart = () => {
      index = 0;
      score = 0;
      answered = false;
      body.hidden = false;
      result.hidden = true;
      if (scoreEl) scoreEl.textContent = "0";
      setProgress(0);
      announce("Academy restarted.");
      renderQuestion(true);
    };

    restartButton?.addEventListener("click", restart);
    if (scoreEl) scoreEl.textContent = "0";
    setProgress(0);
    renderQuestion(false);
  }

  setHeaderState();
  initReveal();
  initScrollSpy();
  initDemo();
  initMission();
  initQuiz();
})();
