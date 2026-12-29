import { readFile, mkdir, writeFile } from "node:fs/promises";
import { brotliCompressSync, gzipSync, gunzipSync, constants } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseNanokaJson } from "./losslessJson.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const versionMode = args.find((arg) => arg.startsWith("--version="))?.split("=")[1] ?? "latest";
if (!["latest", "live"].includes(versionMode)) throw new Error("Use --version=latest or --version=live");
const definitions = {
  maze: { index: "maze.json", kind: "maze", cache: "moc" },
  monster: { index: "monster.json", kind: "monster", cache: "monster" },
  odyssey: { index: "maze_odyssey.json", kind: "odyssey" },
  peak: { index: "maze_peak.json", kind: "peak", cache: "aa" },
};
const selected = args.find((arg) => arg.startsWith("--collection="))?.split("=")[1];
if (selected && !definitions[selected]) throw new Error("Unknown collection");
const languages = ["en", "zh", "ja", "ko"];
const api = "https://static.nanoka.cc";
async function getJson(url, optional = false) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (optional && response.status === 404) return null;
      if (!response.ok) throw new Error(`${response.status}: ${url}`);
      return parseNanokaJson(await response.text());
    } catch (error) {
      if (attempt >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
}
const manifest = await getJson(`${api}/manifest.json`);
const version = manifest?.hsr?.[versionMode];
if (!version) throw new Error(`No HSR ${versionMode} version in manifest`);

async function readCache(cache, id, language) {
  if (!cache) return undefined;
  const suffix = language === "en" ? "" : `.${language}`;
  try {
    const text = await readFile(path.join(root, "data", "nanoka", cache, version, `${id}${suffix}.json`), "utf8");
    let unsafe = false;
    JSON.parse(text, (_key, value) => {
      if (typeof value === "number" && Number.isInteger(value) && !Number.isSafeInteger(value)) unsafe = true;
      return value;
    });
    // Older caches may already have rounded large IDs. Fetch those again.
    return unsafe ? undefined : parseNanokaJson(text);
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

const results = [];
for (const [name, definition] of Object.entries(definitions)) {
  if (selected && selected !== name) continue;
  const index = await getJson(`${api}/hsr/${version}/${definition.index}`);
  const ids = Object.keys(index);
  if (!ids.length) throw new Error(`Empty ${name} index`);
  const entries = new Array(ids.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(6, ids.length) }, async () => {
    while (cursor < ids.length) {
      const position = cursor++;
      const id = ids[position];
      const localized = {};
      for (const language of languages) {
        const cached = await readCache(definition.cache, id, language);
        localized[language] = cached ?? await getJson(
          `${api}/hsr/${version}/${language}/${definition.kind}/${id}.json`, language !== "en"
        );
      }
      if (!localized.en) throw new Error(`Missing English detail for ${name}/${id}`);
      entries[position] = [id, localized];
    }
  }));
  const collection = { schemaVersion: 1, sourceVersion: version, index, details: Object.fromEntries(entries) };
  const json = Buffer.from(`${JSON.stringify(collection)}\n`);
  const packed = gzipSync(json, { level: 9 });
  if (!gunzipSync(packed).equals(json)) throw new Error(`Gzip round trip failed for ${name}`);
  results.push({ name, json, packed });
  console.log(`${name}: ${ids.length} records from HSR ${version}`);
}

if (!args.includes("--dry-run")) {
  const dataDir = path.join(root, "data");
  const bundleDir = path.join(root, "public/hsr/data");
  await mkdir(dataDir, { recursive: true });
  await mkdir(bundleDir, { recursive: true });
  for (const { name, json, packed } of results) {
    const base = `nanoka_collection_${name}.json`;
    await writeFile(path.join(dataDir, `${base}.br`), brotliCompressSync(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }));
    await writeFile(path.join(bundleDir, `${base}.bin`), packed);
  }
}
