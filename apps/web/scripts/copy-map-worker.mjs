// MapLibre runs its worker from a URL, so bundlers can't include it. Serve its own files.
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = dirname(fileURLToPath(import.meta.resolve("maplibre-gl")));
const manifest = await readFile(join(dist, "../package.json"), "utf8");
const root = fileURLToPath(new URL("../public/maplibre/", import.meta.url));
const target = join(root, JSON.parse(manifest).version);

await rm(root, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  await cp(join(dist, file), join(target, file));
}
