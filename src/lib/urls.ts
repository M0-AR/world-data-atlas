const rawBase = import.meta.env.BASE_URL || "/";
export const BASE_PATH = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;

export function withBase(path = "/"): string {
  if (!path) return BASE_PATH;
  if (/^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(path) || path.startsWith("#") || path.startsWith("mailto:")) return path;
  if (path === "/") return BASE_PATH;
  return `${BASE_PATH}${path.replace(/^\/+/, "")}`;
}
