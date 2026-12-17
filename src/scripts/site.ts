import { withBase } from "../lib/urls";

type SearchEntry = {
  title: string;
  subtitle: string;
  url: string;
  type: string;
  keywords?: string;
};

let searchIndexPromise: Promise<SearchEntry[]> | null = null;

function loadSearchIndex() {
  if (!searchIndexPromise) {
    searchIndexPromise = fetch(withBase("/search-index.json"))
      .then(response => {
        if (!response.ok) throw new Error(`Search index returned ${response.status}`);
        return response.json() as Promise<SearchEntry[]>;
      })
      .catch(() => []);
  }
  return searchIndexPromise;
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function scoreEntry(entry: SearchEntry, query: string) {
  const title = normalize(entry.title);
  const subtitle = normalize(entry.subtitle ?? "");
  const keywords = normalize(entry.keywords ?? "");
  if (title === query) return 100;
  if (title.startsWith(query)) return 50;
  if (title.includes(query)) return 30;
  if (subtitle.startsWith(query)) return 20;
  if (subtitle.includes(query)) return 12;
  if (keywords.includes(query)) return 6;
  return 0;
}

function setupSearch() {
  const form = document.querySelector<HTMLFormElement>("[data-site-search]");
  if (!form) return;
  const input = form.querySelector<HTMLInputElement>("input[type='search']");
  const popup = form.querySelector<HTMLElement>("[data-search-popup]");
  const list = form.querySelector<HTMLUListElement>("[data-search-list]");
  const empty = form.querySelector<HTMLElement>("[data-search-empty]");
  if (!input || !popup || !list || !empty) return;

  let entries: SearchEntry[] = [];
  let activeIndex = -1;
  let currentResults: SearchEntry[] = [];
  let loaded = false;

  const close = () => {
    popup.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = -1;
  };

  const setActive = (index: number) => {
    const items = Array.from(list.querySelectorAll<HTMLElement>("[role='option']"));
    if (!items.length) return;
    activeIndex = Math.max(0, Math.min(index, items.length - 1));
    items.forEach((item, itemIndex) => {
      const active = itemIndex === activeIndex;
      item.setAttribute("aria-selected", String(active));
      if (active) {
        input.setAttribute("aria-activedescendant", item.id);
        item.scrollIntoView({ block: "nearest" });
      }
    });
  };

  const render = (query: string) => {
    const normalized = normalize(query);
    list.replaceChildren();
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");
    if (!normalized) {
      popup.hidden = true;
      input.setAttribute("aria-expanded", "false");
      return;
    }
    const scored = entries
      .map(entry => ({ entry, score: scoreEntry(entry, normalized) }))
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
      .slice(0, 6)
      .map(item => item.entry);
    currentResults = scored;
    if (!scored.length) {
      empty.hidden = false;
      empty.textContent = loaded ? "No matching pages. Press Enter to search all." : "Search is loading…";
      popup.hidden = false;
      input.setAttribute("aria-expanded", "true");
      return;
    }
    empty.hidden = true;
    for (const [index, entry] of scored.entries()) {
      const item = document.createElement("li");
      item.setAttribute("role", "presentation");
      const link = document.createElement("a");
      link.id = `site-search-option-${index}`;
      link.href = entry.url;
      link.setAttribute("role", "option");
      link.setAttribute("aria-selected", "false");
      const title = document.createElement("strong");
      title.textContent = entry.title;
      const subtitle = document.createElement("span");
      subtitle.textContent = entry.subtitle;
      link.append(title, subtitle);
      item.append(link);
      list.append(item);
    }
    popup.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };

  const ensureLoaded = async () => {
    if (loaded) return;
    entries = await loadSearchIndex();
    loaded = true;
    if (input.value.trim()) render(input.value);
  };

  input.addEventListener("focus", () => {
    void ensureLoaded();
    if (input.value.trim()) render(input.value);
  });
  input.addEventListener("input", () => {
    void ensureLoaded().then(() => render(input.value));
  });
  input.addEventListener("keydown", event => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (popup.hidden) render(input.value);
      setActive(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(activeIndex - 1);
    } else if (event.key === "Enter" && activeIndex >= 0) {
      const entry = currentResults[activeIndex];
      if (entry) {
        event.preventDefault();
        window.location.href = entry.url;
      }
    } else if (event.key === "Escape") {
      close();
    }
  });
  input.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (!form.contains(document.activeElement)) close();
    }, 140);
  });
  document.addEventListener("pointerdown", event => {
    if (!form.contains(event.target as Node)) close();
  });
  form.addEventListener("submit", event => {
    if (activeIndex >= 0 && currentResults[activeIndex]) {
      event.preventDefault();
      window.location.href = currentResults[activeIndex].url;
    }
  });
}

function setupMenu() {
  const toggle = document.querySelector<HTMLButtonElement>("[data-menu-toggle]");
  const nav = document.querySelector<HTMLElement>("[data-site-nav]");
  if (!toggle || !nav) return;
  const setOpen = (open: boolean) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.addEventListener("click", () => {
    setOpen(!nav.classList.contains("is-open"));
  });
  nav.addEventListener("click", event => {
    if ((event.target as HTMLElement).closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") setOpen(false);
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 760) setOpen(false);
  });
}

setupSearch();
setupMenu();
