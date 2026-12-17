import { cp, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");

await mkdir(dist, { recursive: true });
await writeFile(path.join(dist, ".nojekyll"), "");
await cp(path.join(root, "preview.html"), path.join(dist, "preview.html"));
await cp(path.join(root, "assets"), path.join(dist, "assets"), { recursive: true });
console.log("postbuild: copied preview.html and assets/ into dist/");
