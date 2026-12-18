import { withBase } from "../lib/urls";

type Ring = number[];
type Polygon = Ring[];
type GeometryCountry = { c: [number, number]; p?: Polygon[] };
type GeometryFile = { source: string; countries: Record<string, GeometryCountry> };
type GlobeDatum = {
  code: string;
  name: string;
  slug: string;
  value: number | null;
  year: number | null;
  href: string;
};
type GlobePayload = { min: number; max: number; countries: GlobeDatum[] };
type BBox = [number, number, number, number];
type Entry = GlobeDatum & { geometry: GeometryCountry; bbox: BBox | null };
type Palette = {
  oceanLight: string;
  oceanMid: string;
  oceanEdge: string;
  low: [number, number, number];
  high: [number, number, number];
  none: string;
  border: string;
  outline: string;
  label: string;
  labelHalo: string;
  highlightFill: string;
  highlightStroke: string;
  dotStroke: string;
};
type View = {
  W: number;
  DPR: number;
  CX: number;
  CY: number;
  baseR: number;
  R: number;
  rot: number;
  tilt: number;
  zoom: number;
};

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const MAX_SIZE = 560;
const MIN_SIZE = 220;
const SPEED = 9;
const START_ROT = -100;
const START_TILT = 16;
const ZOOM_MIN = 1;
const ZOOM_MAX = 3;
const DEFAULT_CAPTION = "Drag to spin · zoom with the + / − buttons · click a country to open its data";
const LABELS = [
  "CHN", "IND", "USA", "IDN", "PAK", "NGA", "BRA", "BGD", "RUS", "MEX",
  "JPN", "ETH", "PHL", "EGY", "COD", "VNM", "IRN", "TUR", "DEU", "THA",
  "GBR", "FRA", "ITA", "ZAF", "MMR", "KEN", "KOR", "COL", "ESP", "UGA",
  "ARG", "DZA", "SDN", "UKR", "IRQ", "AFG", "POL", "CAN"
];

const PALETTES: Record<"light" | "dark", Palette> = {
  light: {
    oceanLight: "#f7fbf9",
    oceanMid: "#dcebe5",
    oceanEdge: "#bfd7cf",
    low: [216, 238, 231],
    high: [11, 92, 80],
    none: "#e5e2d8",
    border: "rgba(255, 253, 248, 0.82)",
    outline: "rgba(11, 103, 89, 0.32)",
    label: "#13352e",
    labelHalo: "rgba(255, 253, 248, 0.88)",
    highlightFill: "rgba(240, 178, 94, 0.4)",
    highlightStroke: "#8a4b06",
    dotStroke: "rgba(255, 253, 248, 0.9)"
  },
  dark: {
    oceanLight: "#1c3b33",
    oceanMid: "#10251f",
    oceanEdge: "#081712",
    low: [27, 68, 59],
    high: [103, 213, 191],
    none: "#3e4a43",
    border: "rgba(8, 23, 18, 0.72)",
    outline: "rgba(103, 213, 191, 0.35)",
    label: "#e9f6f1",
    labelHalo: "rgba(6, 17, 13, 0.82)",
    highlightFill: "rgba(240, 178, 94, 0.28)",
    highlightStroke: "#f0b25e",
    dotStroke: "rgba(6, 17, 13, 0.85)"
  }
};

const numberFormatter = new Intl.NumberFormat("en-US");

let geometryPromise: Promise<GeometryFile> | null = null;

function loadGeometry() {
  if (!geometryPromise) {
    geometryPromise = fetch(withBase("/assets/world-population-geometry.json")).then(response => {
      if (!response.ok) throw new Error(`Globe geometry request failed with ${response.status}`);
      return response.json() as Promise<GeometryFile>;
    });
  }
  return geometryPromise;
}

function wrapLon(value: number) {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

function bboxFor(geometry: GeometryCountry): BBox | null {
  if (!geometry.p?.length) return null;
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const polygon of geometry.p) {
    for (const ring of polygon) {
      for (let index = 0; index < ring.length - 1; index += 2) {
        const lon = ring[index];
        const lat = ring[index + 1];
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }
  return Number.isFinite(minLon) ? [minLon, minLat, maxLon, maxLat] : null;
}

function project(lon: number, lat: number, view: View): [number, number, number] {
  const lambda = (lon - view.rot) * DEG;
  const phi = lat * DEG;
  const tilt = view.tilt * DEG;
  const cosPhi = Math.cos(phi);
  const cosLambda = Math.cos(lambda);
  const c = Math.sin(tilt) * Math.sin(phi) + Math.cos(tilt) * cosPhi * cosLambda;
  const x = cosPhi * Math.sin(lambda);
  const y = Math.cos(tilt) * Math.sin(phi) - Math.sin(tilt) * cosPhi * cosLambda;
  return [view.CX + view.R * x, view.CY - view.R * y, c];
}

function unproject(mx: number, my: number, view: View): [number, number] | null {
  const x = (mx - view.CX) / view.R;
  const y = (view.CY - my) / view.R;
  const radiusSq = x * x + y * y;
  if (radiusSq > 1) return null;
  const z = Math.sqrt(1 - radiusSq);
  const tilt = view.tilt * DEG;
  const sinPhi = y * Math.cos(tilt) + z * Math.sin(tilt);
  const lambda = Math.atan2(x, z * Math.cos(tilt) - y * Math.sin(tilt));
  return [wrapLon(lambda / DEG + view.rot), Math.asin(clamp(sinPhi, -1, 1)) / DEG];
}

function ringContains(ring: Ring, lon: number, lat: number) {
  let inside = false;
  const length = ring.length;
  for (let i = 0, j = length - 2; i < length; j = i, i += 2) {
    const xi = ring[i];
    const yi = ring[i + 1];
    const xj = ring[j];
    const yj = ring[j + 1];
    const xi2 = xi + (xi - lon > 180 ? -360 : lon - xi > 180 ? 360 : 0);
    const xj2 = xj + (xj - lon > 180 ? -360 : lon - xj > 180 ? 360 : 0);
    if (yi > lat !== yj > lat && lon < ((xj2 - xi2) * (lat - yi)) / (yj - yi) + xi2) {
      inside = !inside;
    }
  }
  return inside;
}

function polygonContains(polygon: Polygon, lon: number, lat: number) {
  if (!polygon.length || !ringContains(polygon[0], lon, lat)) return false;
  for (let index = 1; index < polygon.length; index += 1) {
    if (ringContains(polygon[index], lon, lat)) return false;
  }
  return true;
}

function countryPath(entry: Entry, view: View) {
  const path = new Path2D();
  if (!entry.geometry.p) return path;
  for (const polygon of entry.geometry.p) {
    for (const ring of polygon) {
      let open = false;
      for (let index = 0; index < ring.length - 1; index += 2) {
        const point = project(ring[index], ring[index + 1], view);
        if (point[2] > 0.005) {
          if (open) path.lineTo(point[0], point[1]);
          else {
            path.moveTo(point[0], point[1]);
            open = true;
          }
        } else if (open) {
          path.closePath();
          open = false;
        }
      }
      if (open) path.closePath();
    }
  }
  return path;
}

function initPopulationGlobe() {
  const found = document.querySelector<HTMLElement>("[data-population-globe]");
  if (!found) return;
  const root: HTMLElement = found;
  const wrap = root.querySelector<HTMLElement>("[data-pop-globe-wrap]")!;
  const canvas = root.querySelector<HTMLCanvasElement>("[data-pop-globe-canvas]")!;
  const caption = root.querySelector<HTMLElement>("[data-pop-globe-caption]")!;
  const fallback = root.querySelector<HTMLElement>("[data-pop-globe-fallback]")!;
  const status = root.querySelector<HTMLElement>("[data-pop-globe-status]");
  const dataElement = root.querySelector<HTMLScriptElement>("[data-pop-globe-data]")!;
  const zoomInButton = root.querySelector<HTMLButtonElement>("[data-pop-globe-zoom-in]");
  const zoomOutButton = root.querySelector<HTMLButtonElement>("[data-pop-globe-zoom-out]");
  const resetButton = root.querySelector<HTMLButtonElement>("[data-pop-globe-reset]");
  const rotateButton = root.querySelector<HTMLButtonElement>("[data-pop-globe-rotate]");
  const buttons = [zoomInButton, zoomOutButton, resetButton, rotateButton].filter(
    (button): button is HTMLButtonElement => Boolean(button)
  );
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    fallback.hidden = false;
    fallback.textContent = "The interactive globe could not start. The country table below still lists every population.";
    root.dataset.ready = "error";
    return;
  }
  const context: CanvasRenderingContext2D = ctx;

  const view: View = {
    W: 560,
    DPR: 1,
    CX: 280,
    CY: 280,
    baseR: 560 * 0.42,
    R: 560 * 0.42,
    rot: START_ROT,
    tilt: START_TILT,
    zoom: 1
  };
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  let palette = darkQuery.matches ? PALETTES.dark : PALETTES.light;
  let entries: Entry[] = [];
  const entryByCode = new Map<string, Entry>();
  let logMin = 0;
  let logMax = 1;
  let ready = false;
  let starting = false;
  let visible = true;
  let rotating = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let dirty = false;
  let raf = 0;
  let lastT = 0;
  let dragging = false;
  let moved = 0;
  let lastX = 0;
  let lastY = 0;
  let pinchDistance = 0;
  let pointerInside = false;
  let keyboardFocused = false;
  let lastInteract = -3000;
  let hoverIso: string | null = null;
  let selectedIso: string | null = null;
  const pointers = new Map<number, { x: number; y: number }>();

  function populationText(entry: Entry) {
    if (entry.value === null) return "population not available";
    return `${numberFormatter.format(entry.value)} people${entry.year !== null ? ` (${entry.year})` : ""}`;
  }

  function showCaption(iso: string | null, withLink: boolean) {
    const entry = iso ? entryByCode.get(iso) : null;
    if (!entry) {
      caption.textContent = DEFAULT_CAPTION;
      return;
    }
    caption.textContent = `${entry.name} — ${populationText(entry)}`;
    if (withLink) {
      caption.append(" · ");
      const link = document.createElement("a");
      link.href = entry.href;
      link.textContent = "open its data →";
      caption.append(link);
    }
  }

  function markDirty() {
    if (!ready) return;
    dirty = true;
    if (!raf) {
      lastT = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  function activeCode() {
    return hoverIso ?? selectedIso;
  }

  function setActive(iso: string | null) {
    const next = iso ?? "";
    if (root.dataset.active === next) return;
    root.dataset.active = next;
    markDirty();
  }

  function setRotation(value: number) {
    view.rot = wrapLon(value);
    root.dataset.rotation = view.rot.toFixed(1);
  }

  function setTilt(value: number) {
    view.tilt = clamp(value, -55, 55);
    root.dataset.tilt = view.tilt.toFixed(1);
  }

  function setZoom(next: number) {
    view.zoom = clamp(next, ZOOM_MIN, ZOOM_MAX);
    view.R = view.baseR * view.zoom;
    root.dataset.zoom = view.zoom.toFixed(2);
    markDirty();
  }

  function syncRotateButton() {
    if (rotateButton) rotateButton.textContent = rotating ? "Pause rotation" : "Play rotation";
    root.dataset.rotating = String(rotating);
  }

  function fillColor(value: number | null) {
    if (value === null || !Number.isFinite(value) || value <= 0) return palette.none;
    const span = logMax - logMin;
    const t = span > 0 ? clamp((Math.log(value) - logMin) / span, 0, 1) : 0.5;
    const red = Math.round(palette.low[0] + (palette.high[0] - palette.low[0]) * t);
    const green = Math.round(palette.low[1] + (palette.high[1] - palette.low[1]) * t);
    const blue = Math.round(palette.low[2] + (palette.high[2] - palette.low[2]) * t);
    return `rgb(${red}, ${green}, ${blue})`;
  }

  function drawLabels(active: string | null) {
    const size = view.W < 380 ? 10 : 11;
    const placed: Array<[number, number]> = [];
    context.font = `650 ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    for (const code of LABELS) {
      const entry = entryByCode.get(code);
      if (!entry) continue;
      const point = project(entry.geometry.c[0], entry.geometry.c[1], view);
      if (point[2] <= 0.25) continue;
      const x = point[0];
      const y = point[1];
      if (x < size * 2 || x > view.W - size * 2 || y < size || y > view.W - size) continue;
      if (placed.some(([px, py]) => Math.abs(px - x) < view.W * 0.115 && Math.abs(py - y) < size * 1.6)) continue;
      placed.push([x, y]);
      context.lineWidth = 3.2;
      context.strokeStyle = palette.labelHalo;
      context.strokeText(entry.name, x, y);
      context.fillStyle = code === active ? palette.highlightStroke : palette.label;
      context.fillText(entry.name, x, y);
    }
  }

  function draw() {
    const { W, DPR, CX, CY, R } = view;
    context.setTransform(DPR, 0, 0, DPR, 0, 0);
    context.clearRect(0, 0, W, W);

    const ocean = context.createRadialGradient(CX - R * 0.32, CY - R * 0.36, R * 0.08, CX, CY, R);
    ocean.addColorStop(0, palette.oceanLight);
    ocean.addColorStop(0.7, palette.oceanMid);
    ocean.addColorStop(1, palette.oceanEdge);

    context.save();
    context.beginPath();
    context.arc(CX, CY, R, 0, TAU);
    context.fillStyle = ocean;
    context.fill();
    context.clip();

    const active = activeCode();
    for (const entry of entries) {
      if (!entry.geometry.p?.length) continue;
      const path = countryPath(entry, view);
      context.fillStyle = fillColor(entry.value);
      context.fill(path, "evenodd");
      context.strokeStyle = entry.code === active ? palette.highlightStroke : palette.border;
      context.lineWidth = entry.code === active ? 1.1 : 0.55;
      context.stroke(path);
    }

    const dotRadius = Math.max(2.2, R * 0.0068);
    for (const entry of entries) {
      if (entry.geometry.p?.length) continue;
      const point = project(entry.geometry.c[0], entry.geometry.c[1], view);
      if (point[2] <= 0.02) continue;
      const isActive = entry.code === active;
      context.beginPath();
      context.arc(point[0], point[1], isActive ? dotRadius + 1.2 : dotRadius, 0, TAU);
      context.fillStyle = fillColor(entry.value);
      context.fill();
      context.lineWidth = isActive ? 1.6 : 0.8;
      context.strokeStyle = isActive ? palette.highlightStroke : palette.dotStroke;
      context.stroke();
    }

    if (active) {
      const entry = entryByCode.get(active);
      if (entry?.geometry.p?.length) {
        const path = countryPath(entry, view);
        context.fillStyle = palette.highlightFill;
        context.fill(path, "evenodd");
        context.strokeStyle = palette.highlightStroke;
        context.lineWidth = 1.15;
        context.stroke(path);
      }
    }

    drawLabels(active);
    context.restore();

    context.beginPath();
    context.arc(CX, CY, R, 0, TAU);
    context.strokeStyle = palette.outline;
    context.lineWidth = 1;
    context.stroke();
  }

  function hitTest(mx: number, my: number): string | null {
    const coordinates = unproject(mx, my, view);
    if (!coordinates) return null;
    const [lon, lat] = coordinates;
    let dotCode: string | null = null;
    let dotDistance = Infinity;
    const dotHitRadius = Math.max(8, view.R * 0.032);
    for (const entry of entries) {
      if (!entry.geometry.p?.length) {
        const point = project(entry.geometry.c[0], entry.geometry.c[1], view);
        if (point[2] <= 0.02) continue;
        const dx = point[0] - mx;
        const dy = point[1] - my;
        const distance = dx * dx + dy * dy;
        if (distance <= dotHitRadius * dotHitRadius && distance < dotDistance) {
          dotCode = entry.code;
          dotDistance = distance;
        }
        continue;
      }
      const box = entry.bbox;
      if (!box) continue;
      if (lat < box[1] - 0.4 || lat > box[3] + 0.4) continue;
      if (box[2] - box[0] < 350 && (lon < box[0] - 0.4 || lon > box[2] + 0.4)) continue;
      for (const polygon of entry.geometry.p) {
        if (polygonContains(polygon, lon, lat)) return entry.code;
      }
    }
    return dotCode;
  }

  function canvasPoint(clientX: number, clientY: number): [number, number] {
    const rect = canvas!.getBoundingClientRect();
    return [((clientX - rect.left) / rect.width) * view.W, ((clientY - rect.top) / rect.height) * view.W];
  }

  function resize() {
    const width = wrap!.clientWidth || MAX_SIZE;
    const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.floor(width)));
    view.W = size;
    view.DPR = Math.min(window.devicePixelRatio || 1, 2);
    view.CX = size / 2;
    view.CY = size / 2;
    view.baseR = size * 0.42;
    view.R = view.baseR * view.zoom;
    canvas!.width = Math.round(size * view.DPR);
    canvas!.height = Math.round(size * view.DPR);
    root.dataset.size = String(size);
  }

  function resetView() {
    setRotation(START_ROT);
    setTilt(START_TILT);
    setZoom(1);
    selectedIso = null;
    hoverIso = null;
    showCaption(null, false);
    setActive(null);
    root.dataset.rotation = view.rot.toFixed(1);
    root.dataset.tilt = view.tilt.toFixed(1);
    markDirty();
  }

  function frame(time: number) {
    raf = 0;
    const dt = Math.min(Math.max((time - lastT) / 1000, 0), 0.05);
    lastT = time;
    const canSpin =
      rotating &&
      !dragging &&
      !pointerInside &&
      !keyboardFocused &&
      !selectedIso &&
      !document.hidden &&
      visible &&
      performance.now() - lastInteract > 2500;
    if (canSpin) {
      setRotation(view.rot - SPEED * dt);
      dirty = true;
    }
    if (dirty) {
      draw();
      dirty = false;
    }
    if (canSpin) raf = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (!ready || raf) return;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function showFallback(message: string) {
    fallback!.hidden = false;
    fallback!.textContent = message;
    root.dataset.ready = "error";
    root.removeAttribute("aria-busy");
    for (const button of buttons) button.disabled = true;
  }

  async function start() {
    if (ready || starting) return;
    starting = true;
    root.dataset.ready = "loading";
    root.setAttribute("aria-busy", "true");
    fallback!.hidden = false;
    fallback!.textContent = "Loading globe…";
    try {
      const payload = JSON.parse(dataElement!.textContent || "{}") as GlobePayload;
      if (!payload || !Array.isArray(payload.countries)) throw new Error("Globe data is missing");
      const geometry = await loadGeometry();
      if (!geometry || typeof geometry !== "object" || !geometry.countries) throw new Error("Globe geometry is missing");
      const values = payload.countries
        .map(country => country.value)
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
      const low = values.length ? Math.min(...values) : 1;
      const high = values.length ? Math.max(...values) : 1;
      logMin = Math.log(low);
      logMax = Math.log(high);
      entries = payload.countries
        .map(country => {
          const shape = geometry.countries[country.code];
          if (!shape || !Array.isArray(shape.c) || shape.c.length !== 2) return null;
          const entry: Entry = { ...country, geometry: shape, bbox: bboxFor(shape) };
          return entry;
        })
        .filter((entry): entry is Entry => entry !== null);
      if (!entries.length) throw new Error("No country outlines matched the data");
      entryByCode.clear();
      for (const entry of entries) entryByCode.set(entry.code, entry);
      ready = true;
      starting = false;
      root.dataset.ready = "ready";
      root.removeAttribute("aria-busy");
      fallback!.hidden = true;
      for (const button of buttons) button.disabled = false;
      syncRotateButton();
      resize();
      root.dataset.rotation = view.rot.toFixed(1);
      root.dataset.tilt = view.tilt.toFixed(1);
      root.dataset.zoom = view.zoom.toFixed(2);
      markDirty();
      if (rotating && visible) startLoop();
    } catch {
      starting = false;
      showFallback("The interactive globe could not start. The country table below still lists every population.");
    }
  }

  function updateHover(event: PointerEvent) {
    const [mx, my] = canvasPoint(event.clientX, event.clientY);
    const iso = hitTest(mx, my);
    canvas!.style.cursor = iso ? "pointer" : "grab";
    if (iso === hoverIso) return;
    hoverIso = iso;
    setActive(iso ?? selectedIso);
    if (iso) showCaption(iso, false);
    else if (selectedIso) showCaption(selectedIso, true);
    else showCaption(null, false);
  }

  canvas.addEventListener("pointerdown", event => {
    if (!ready || (event.pointerType === "mouse" && event.button !== 0)) return;
    keyboardFocused = false;
    lastInteract = performance.now();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional.
    }
    if (pointers.size === 1) {
      dragging = true;
      moved = 0;
      lastX = event.clientX;
      lastY = event.clientY;
      pinchDistance = 0;
    } else if (pointers.size === 2) {
      const pair = Array.from(pointers.values());
      pinchDistance = Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
      dragging = false;
    }
    if (hoverIso) {
      hoverIso = null;
      setActive(selectedIso);
    }
  });

  canvas.addEventListener("pointermove", event => {
    if (!ready) return;
    const tracked = pointers.get(event.pointerId);
    if (!tracked) {
      if (event.pointerType === "mouse") updateHover(event);
      return;
    }
    tracked.x = event.clientX;
    tracked.y = event.clientY;
    if (pointers.size >= 2) {
      const pair = Array.from(pointers.values());
      const distance = Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
      if (pinchDistance > 0 && distance > 0) setZoom(view.zoom * (distance / pinchDistance));
      pinchDistance = distance;
      moved = 100;
      return;
    }
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    moved += Math.abs(dx) + Math.abs(dy);
    lastX = event.clientX;
    lastY = event.clientY;
    if (moved > 4) {
      lastInteract = performance.now();
      setRotation(view.rot - dx * 0.22);
      setTilt(view.tilt + dy * 0.2);
      if (hoverIso) {
        hoverIso = null;
        setActive(null);
        showCaption(null, false);
      }
      canvas.classList.add("is-dragging");
    }
    markDirty();
  });

  function endPointer(event: PointerEvent, allowTap: boolean) {
    if (!ready) return;
    lastInteract = performance.now();
    const wasTracked = pointers.delete(event.pointerId);
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture was not active.
    }
    if (pointers.size === 1) {
      const remaining = Array.from(pointers.values())[0];
      lastX = remaining.x;
      lastY = remaining.y;
      pinchDistance = 0;
      dragging = true;
      return;
    }
    if (pointers.size === 0) {
      dragging = false;
      pinchDistance = 0;
      canvas.classList.remove("is-dragging");
    }
    if (!allowTap || !wasTracked || moved > 6) {
      if (rotating) startLoop();
      return;
    }
    const [mx, my] = canvasPoint(event.clientX, event.clientY);
    const iso = hitTest(mx, my);
    if (!iso) {
      selectedIso = null;
      hoverIso = null;
      setActive(null);
      showCaption(null, false);
      if (status && (event.pointerType === "touch" || event.pointerType === "pen")) status.textContent = "Selection cleared.";
      if (rotating) startLoop();
      return;
    }
    const entry = entryByCode.get(iso);
    if (!entry) return;
    if (event.pointerType !== "touch" && event.pointerType !== "pen") {
      setActive(iso);
      window.location.assign(entry.href);
      return;
    }
    if (selectedIso === iso) {
      if (status) status.textContent = `Opening ${entry.name}.`;
      window.location.assign(entry.href);
      return;
    }
    selectedIso = iso;
    hoverIso = null;
    setActive(iso);
    showCaption(iso, true);
    if (status) {
      status.textContent = `${entry.name}, ${populationText(entry)}. ${entry.name} selected. Activate the open its data link to open its profile.`;
    }
    markDirty();
    if (rotating) startLoop();
  }

  canvas.addEventListener("pointerup", event => endPointer(event, true));
  canvas.addEventListener("pointercancel", event => {
    lastInteract = performance.now();
    pointers.delete(event.pointerId);
    if (pointers.size === 0) {
      dragging = false;
      pinchDistance = 0;
      canvas.classList.remove("is-dragging");
    }
    if (rotating) startLoop();
  });
  canvas.addEventListener("pointerenter", event => {
    if (event.pointerType === "mouse") pointerInside = true;
  });
  canvas.addEventListener("pointerleave", () => {
    pointerInside = false;
    if (dragging) return;
    hoverIso = null;
    canvas.style.cursor = "grab";
    setActive(selectedIso);
    if (selectedIso) showCaption(selectedIso, true);
    else showCaption(null, false);
    if (rotating) startLoop();
  });
  canvas.addEventListener("dblclick", event => {
    if (!ready) return;
    event.preventDefault();
    setZoom(view.zoom * (event.shiftKey ? 1 / 1.4 : 1.4));
    if (rotating) startLoop();
  });
  canvas.addEventListener(
    "wheel",
    event => {
      if (!ready || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      setZoom(view.zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2));
      if (rotating) startLoop();
    },
    { passive: false }
  );
  canvas.addEventListener("keydown", event => {
    if (!ready) return;
    let handled = true;
    switch (event.key) {
      case "ArrowLeft":
        setRotation(view.rot + 12);
        break;
      case "ArrowRight":
        setRotation(view.rot - 12);
        break;
      case "ArrowUp":
        setTilt(view.tilt + 10);
        break;
      case "ArrowDown":
        setTilt(view.tilt - 10);
        break;
      case "+":
      case "=":
        setZoom(view.zoom * 1.25);
        break;
      case "-":
      case "_":
        setZoom(view.zoom / 1.25);
        break;
      case "Home":
      case "0":
        resetView();
        break;
      case "Escape":
        if (selectedIso || hoverIso) {
          selectedIso = null;
          hoverIso = null;
          setActive(null);
          showCaption(null, false);
          if (status) status.textContent = "Selection cleared.";
        } else {
          handled = false;
        }
        break;
      default:
        handled = false;
    }
    if (!handled) return;
    event.preventDefault();
    keyboardFocused = true;
    markDirty();
  });
  canvas.addEventListener("focus", () => {
    if (canvas.matches(":focus-visible")) keyboardFocused = true;
  });
  canvas.addEventListener("blur", () => {
    keyboardFocused = false;
    if (rotating) startLoop();
  });

  zoomInButton?.addEventListener("click", () => {
    setZoom(view.zoom * 1.25);
    if (rotating) startLoop();
  });
  zoomOutButton?.addEventListener("click", () => {
    setZoom(view.zoom / 1.25);
    if (rotating) startLoop();
  });
  resetButton?.addEventListener("click", () => {
    resetView();
    if (rotating) startLoop();
  });
  rotateButton?.addEventListener("click", () => {
    rotating = !rotating;
    if (rotating) lastInteract = -3000;
    syncRotateButton();
    if (rotating) startLoop();
    else markDirty();
  });

  function handleResize() {
    if (!ready) return;
    const width = wrap!.clientWidth;
    if (!width) return;
    const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.floor(width)));
    if (size === view.W) return;
    resize();
    markDirty();
  }
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(handleResize).observe(wrap);
  else window.addEventListener("resize", handleResize);

  const onThemeChange = () => {
    palette = darkQuery.matches ? PALETTES.dark : PALETTES.light;
    markDirty();
  };
  if (typeof darkQuery.addEventListener === "function") darkQuery.addEventListener("change", onThemeChange);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && ready && rotating && visible) startLoop();
  });

  if (typeof IntersectionObserver !== "undefined") {
    visible = false;
    const observer = new IntersectionObserver(
      observed => {
        visible = Boolean(observed[0]?.isIntersecting);
        if (visible) {
          void start();
          if (ready && rotating) startLoop();
        } else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "300px 0px" }
    );
    observer.observe(root);
  } else {
    void start();
  }
}

initPopulationGlobe();
