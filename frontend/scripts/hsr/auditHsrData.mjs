import { readFile, writeFile, readdir } from "node:fs/promises";
import { brotliCompressSync, brotliDecompressSync, gzipSync, gunzipSync, constants } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mergeNanokaNames } from "./nanokaNames.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sourceDir = path.join(root, "data");
const bundleDir = path.join(root, "public/hsr/data");
const args = new Set(process.argv.slice(2));
if (args.has("--write") && !args.has("--repair-names")) {
  throw new Error("--write requires --repair-names");
}
const categories = {
  avatar_index: "character.json", lightcone: "lightcone.json",
  relic: "relicset.json", monster: "monster.json", moc: "maze.json",
  pf: "maze_extra.json", as: "maze_boss.json", peak: "maze_peak.json",
};
const languages = ["en", "cn", "jp", "kr", "vi", "de", "es", "fr", "id", "pt", "ru", "th"];
const hasText = (value) => typeof value === "string" && Boolean(value.trim());
const localizedFields = new Set(["Name", "Desc", "Description", "BGDesc", "SimpleDesc", "BriefDescription", "TypeDesc", "PointName", "PointDesc"]);
function translationCoverage(value) {
  const counts = Object.fromEntries(languages.map((lang) => [lang, 0]));
  let total = 0;
  function visit(node) {
    if (!node || typeof node !== "object") return;
    for (const [key, child] of Object.entries(node)) {
      if (localizedFields.has(key) && child && typeof child === "object" && !Array.isArray(child)) {
        total++;
        for (const lang of languages) if (hasText(child[lang])) counts[lang]++;
      } else visit(child);
    }
  }
  visit(value);
  return { total, counts };
}
const getJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return response.json();
};
const manifest = args.has("--repair-names") ? await getJson("https://static.nanoka.cc/manifest.json") : null;
const live = manifest?.hsr?.live;
if (args.has("--repair-names") && !live) throw new Error("No live HSR version in Nanoka manifest");

let errors = 0;
for (const [category, indexPath] of Object.entries(categories)) {
  const source = path.join(sourceDir, `${category}.json.br`);
  const bundle = path.join(bundleDir, `${category}.json.bin`);
  try {
    const raw = brotliDecompressSync(await readFile(source));
    const data = JSON.parse(raw);
    const bundled = gunzipSync(await readFile(bundle));
    const bundleMatches = raw.equals(bundled);
    const rows = Object.values(data);
    const counts = Object.fromEntries(languages.map((lang) => [lang, rows.filter((row) => hasText(row.Name?.[lang])).length]));
    console.log(`${category}: ${rows.length} records; names ${languages.map((lang) => `${lang}=${counts[lang]}`).join(" ")}; bundle ${bundleMatches ? "OK" : "differs"}`);
    if (args.has("--details")) {
      const coverage = translationCoverage(data);
      console.log(`  Localized fields: ${coverage.total}; missing ${languages.map((lang) => `${lang}=${coverage.total - coverage.counts[lang]}`).join(" ")}`);
    }
    if (!bundleMatches) errors++;
    if (!bundleMatches && args.has("--write")) throw new Error("Source and bundle differ; refusing to overwrite either");
    if (!live) continue;
    const index = await getJson(`https://static.nanoka.cc/hsr/${live}/${indexPath}`);
    let repaired = 0;
    for (const [id, row] of Object.entries(data)) {
      if (!row?.Name || !index[id]) continue;
      const incoming = mergeNanokaNames({}, index[id]);
      const missing = Object.fromEntries(Object.entries(incoming).filter(([lang, value]) => !hasText(row.Name[lang]) && hasText(value)));
      if (!Object.keys(missing).length) continue;
      row.Name = { ...row.Name, ...missing };
      repaired++;
    }
    console.log(`  ${repaired} records have missing names available in live ${live}${args.has("--write") ? " (write enabled)" : " (dry run)"}`);
    if (repaired && args.has("--write")) {
      const json = Buffer.from(`${JSON.stringify(data)}\n`);
      await writeFile(source, brotliCompressSync(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }));
      await writeFile(bundle, gzipSync(json, { level: 9 }));
    }
  } catch (error) {
    console.error(`${category}: ${error.message}`);
    errors++;
  }
}

const detailDir = path.join(sourceDir, "avatar_detail");
const detailFiles = (await readdir(detailDir)).filter((name) => name.endsWith(".json.br"));
let readable = 0;
const detailCoverage = { total: 0, counts: Object.fromEntries(languages.map((lang) => [lang, 0])) };
for (const name of detailFiles) {
  try {
    const detail = JSON.parse(brotliDecompressSync(await readFile(path.join(detailDir, name))).toString("utf8"));
    if (args.has("--details")) {
      const coverage = translationCoverage(detail);
      detailCoverage.total += coverage.total;
      for (const lang of languages) detailCoverage.counts[lang] += coverage.counts[lang];
    }
    readable++;
  } catch (error) {
    console.error(`avatar_detail/${name}: ${error.message}`);
    errors++;
  }
}
console.log(`Character details readable: ${readable}/${detailFiles.length}`);
if (args.has("--details")) {
  console.log(`Character detail localized fields: ${detailCoverage.total}; missing ${languages.map((lang) => `${lang}=${detailCoverage.total - detailCoverage.counts[lang]}`).join(" ")}`);
}

const messageDir = path.join(root, "src/pages/hsr-app/messages");
function messageKeys(value, prefix = "") {
  if (!value || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, child]) => messageKeys(child, prefix ? `${prefix}.${key}` : key));
}
const englishKeys = new Set(messageKeys(JSON.parse(await readFile(path.join(messageDir, "en.json"), "utf8"))));
for (const file of (await readdir(messageDir)).filter((name) => name.endsWith(".json"))) {
  const keys = new Set(messageKeys(JSON.parse(await readFile(path.join(messageDir, file), "utf8"))));
  const missing = [...englishKeys].filter((key) => !keys.has(key));
  console.log(`UI ${file}: ${missing.length} missing English keys`);
  if (missing.length) {
    console.log(`  ${missing.slice(0, 10).join(", ")}`);
    errors++;
  }
}
if (errors) process.exitCode = 1;
