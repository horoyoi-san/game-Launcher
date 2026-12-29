import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const api = "https://static.nanoka.cc";
async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return response.json();
}
const manifest = await getJson(`${api}/manifest.json`);
const version = manifest?.hsr?.latest;
if (!version) throw new Error("Missing HSR latest version");
console.log(`Nanoka HSR latest: ${version}, live: ${manifest.hsr.live}`);
const categories = [
  ["character", "character", "avatar_index"], ["lightcone", "lightcone", "lightcone"],
  ["relicset", "relicset", "relic"], ["monster", "monster", "monster"],
  ["MOC", "maze", "moc"], ["PF", "maze_extra", "pf"],
  ["AS", "maze_boss", "as"], ["Peak", "maze_peak", "peak"],
  ["Odyssey", "maze_odyssey", "nanoka_collection_odyssey"],
];
let missingCount = 0;
for (const [name, index, bundle] of categories) {
  const remote = await getJson(`${api}/hsr/${version}/${index}.json`);
  const bytes = await readFile(path.join(root, "public/hsr/data", `${bundle}.json.bin`));
  const local = JSON.parse(gunzipSync(bytes).toString("utf8"));
  const records = local.schemaVersion ? local.index : local;
  const missing = Object.keys(remote).filter(id => !Object.hasOwn(records, id));
  missingCount += missing.length;
  console.log(`${name}: source ${Object.keys(remote).length}, bundled ${Object.keys(records).length}, missing ${missing.length}${missing.length ? ` (${missing.join(", ")})` : ""}${local.sourceVersion ? `, version ${local.sourceVersion}` : ""}`);
  if (local.sourceVersion && local.sourceVersion !== version) {
    console.log(`  Collection version differs from latest ${version}`);
    missingCount++;
  }
}
console.log("This checks IDs and collection versions, not individual field changes or translations.");
if (missingCount) process.exitCode = 1;
