import { withBase } from "../lib/urls";

type GlobeNodeData = {
  id: string;
  label: string;
  value: string;
  year: number | null;
  description: string;
  href: string;
};

type GlobeApi = {
  setPaused(value: boolean): boolean;
  isPaused(): boolean;
  focus(id: string): boolean;
  setSelected(id: string | null): void;
  resetView(): void;
  zoom(factor: number): void;
  getDebugState(): Record<string, unknown>;
};

type Atlas3DGlobal = {
  createGlobe(canvas: HTMLCanvasElement, options: Record<string, unknown>): GlobeApi;
};

declare global {
  interface Window {
    Atlas3D?: Atlas3DGlobal;
  }
}

let enginePromise: Promise<Atlas3DGlobal> | null = null;

function loadEngine(): Promise<Atlas3DGlobal> {
  if (window.Atlas3D) return Promise.resolve(window.Atlas3D);
  if (!enginePromise) {
    enginePromise = new Promise<Atlas3DGlobal>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = withBase("/assets/atlas-3d.js");
      script.async = true;
      script.onload = () => {
        if (window.Atlas3D) resolve(window.Atlas3D);
        else reject(new Error("3D engine did not register"));
      };
      script.onerror = () => reject(new Error("3D engine failed to load"));
      document.head.append(script);
    });
  }
  return enginePromise;
}

function showFallback(root: HTMLElement) {
  root.classList.add("is-fallback");
  const fallback = root.querySelector<HTMLElement>("[data-globe-fallback]");
  if (fallback) fallback.hidden = false;
  root.querySelectorAll<HTMLButtonElement>("[data-globe-pause], [data-globe-reset], [data-globe-zoom-in], [data-globe-zoom-out]").forEach(button => {
    button.disabled = true;
  });
  const status = root.querySelector<HTMLElement>("[data-globe-status]");
  if (status) status.textContent = "The interactive 3D view could not start. The indicator list remains available.";
}

async function initGlobe(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>(".globe-canvas");
  const dataElement = root.querySelector<HTMLScriptElement>("[data-globe-data]");
  const shell = root;
  const labelContainer = root.querySelector<HTMLElement>("[data-globe-labels]");
  const pauseButton = root.querySelector<HTMLButtonElement>("[data-globe-pause]");
  const resetButton = root.querySelector<HTMLButtonElement>("[data-globe-reset]");
  const zoomInButton = root.querySelector<HTMLButtonElement>("[data-globe-zoom-in]");
  const zoomOutButton = root.querySelector<HTMLButtonElement>("[data-globe-zoom-out]");
  const captionText = root.querySelector<HTMLElement>("[data-globe-caption-text]");
  const captionLink = root.querySelector<HTMLAnchorElement>("[data-globe-caption-link]");
  const fallback = root.querySelector<HTMLElement>("[data-globe-fallback]");
  const nodeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-globe-node]"));
  if (!canvas || !dataElement) return;

  let nodes: GlobeNodeData[] = [];
  try {
    nodes = JSON.parse(dataElement.textContent || "[]") as GlobeNodeData[];
  } catch {
    showFallback(root);
    return;
  }
  const nodeById = new Map(nodes.map(node => [node.id, node]));

  const engine = await loadEngine().catch(() => null);
  if (!engine) {
    showFallback(root);
    return;
  }

  let api: GlobeApi;
  let pauseSync = () => {};
  const selectNode = (id: string) => {
    const node = nodeById.get(id);
    if (!node || !captionText) return;
    captionText.textContent = `${node.label}: ${node.value}${node.year ? ` (${node.year})` : ""}. ${node.description}`;
    if (captionLink) {
      captionLink.hidden = false;
      captionLink.href = node.href;
      captionLink.textContent = `Open the ${node.label.toLowerCase()} indicator →`;
    }
    nodeButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.globeNode === id)));
  };

  try {
    api = engine.createGlobe(canvas, {
      nodes,
      labelContainer,
      respectReducedMotion: true,
      autoRotateSpeed: 0.05,
      onSelect: (node: { id: string }) => selectNode(node.id),
      onFallback: () => showFallback(root),
      onReady: () => {
        root.classList.add("is-ready");
        if (fallback) fallback.hidden = true;
      }
    });
  } catch {
    showFallback(root);
    return;
  }

  pauseSync = () => {
    if (pauseButton) pauseButton.textContent = api.isPaused() ? "Play 3D" : "Pause 3D";
  };
  shell.addEventListener("atl3d:pausechange", pauseSync);
  pauseSync();

  pauseButton?.addEventListener("click", () => {
    api.setPaused(!api.isPaused());
    pauseSync();
  });
  resetButton?.addEventListener("click", () => api.resetView());
  zoomInButton?.addEventListener("click", () => api.zoom(0.9));
  zoomOutButton?.addEventListener("click", () => api.zoom(1.1));
  nodeButtons.forEach(button => {
    button.addEventListener("click", () => {
      const id = button.dataset.globeNode;
      if (!id) return;
      api.focus(id);
      api.setSelected(id);
      selectNode(id);
    });
  });
}

document.querySelectorAll<HTMLElement>("[data-globe]").forEach(root => {
  void initGlobe(root);
});
