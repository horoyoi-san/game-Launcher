import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = path.join(frontendRoot, "public", "wuwa");
const dataRoot = path.join(outputRoot, "data");
const assetRoot = path.join(outputRoot, "assets");
const baseUrl = "https://static.nanoka.cc";
const gameKey = "ww";
const categories = ["character", "weapon", "monster", "echo"];
const locales = ["en", "zh", "ja", "ko"];
const elements = { 1: "glacio", 2: "fusion", 3: "electro", 4: "aero", 5: "spectro", 6: "havoc" };
const requestedVersion = process.argv.find((arg) => arg.startsWith("--version="))?.split("=")[1] ?? "latest";
if (!new Set(["live", "latest"]).has(requestedVersion)) throw new Error("Use --version=live or --version=latest");

async function fetchResponse(url) {
    let lastError;
    for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
            const response = await fetch(url, { headers: { "user-agent": "game-Launcher Wuthering Waves data updater" } });
            if (response.ok) return response;
            if (response.status !== 429 && response.status < 500) throw new Error(`${response.status} ${response.statusText}: ${url}`);
            lastError = new Error(`${response.status} ${response.statusText}: ${url}`);
        } catch (error) { lastError = error; }
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
    throw lastError;
}
async function fetchJson(url) { return (await fetchResponse(url)).json(); }
async function pool(items, limit, task) {
    let cursor = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (cursor < items.length) { const index = cursor++; await task(items[index], index); }
    });
    await Promise.all(workers);
}
function assetUrl(value) {
    if (typeof value !== "string" || !value) return null;
    if (/^https?:\/\//i.test(value)) {
        try { const url = new URL(value); return url.hostname === "static.nanoka.cc" ? url : null; } catch { return null; }
    }
    let clean = value.replaceAll("\\", "/").replace(/^\.\//, "");
    clean = clean.replace(/^\/Game\/Aki\/UI\/UIResources\//i, "UIResources/");
    clean = clean.replace(/^\/Game\/Aki\/UI\//i, "");
    if (clean.startsWith("/Game/Aki/UI/UIResources/")) clean = clean.slice("/Game/Aki/UI/".length);
    if (clean.startsWith("UIResources/")) {
        const knownImageExtension = /\.(webp|png|jpe?g|avif)$/i.test(clean);
        if (!knownImageExtension) {
            const dotIndex = clean.indexOf(".", clean.lastIndexOf("/") + 1);
            if (dotIndex >= 0) clean = clean.slice(0, dotIndex);
            clean += ".webp";
        }
    }
    if (clean.startsWith("/assets/ww/")) return new URL(clean, baseUrl);
    if (clean.startsWith("assets/ww/")) return new URL(`/${clean}`, baseUrl);
    if (clean.startsWith("UIResources/") && /\.(webp|png|jpe?g|avif)$/i.test(clean)) return new URL(`/assets/ww/${clean}`, baseUrl);
    return null;
}
function collectAssets(value, key = "", found = new Map()) {
    if (typeof value === "string") {
        if (/(icon|image|portrait|picture|art|path|figure|avatar|background|live2d|skin)/i.test(key)) {
            const url = assetUrl(value);
            if (url) found.set(url.href, url);
        }
        return found;
    }
    if (Array.isArray(value)) { for (const item of value) collectAssets(item, key, found); return found; }
    if (value && typeof value === "object") for (const [childKey, child] of Object.entries(value)) collectAssets(child, childKey, found);
    return found;
}
function imageRecord(indexEntry, detail) {
    const refs = [...collectAssets(indexEntry).values(), ...collectAssets(detail).values()];
    const unique = [...new Map(refs.map((url) => [url.href, url])).values()];
    const local = unique.map((url) => `/wuwa/assets/${decodeURIComponent(url.pathname.slice("/assets/ww/".length))}`);
    const rolePileUrl = assetUrl(indexEntry?.background);
    const rolePile = rolePileUrl ? `/wuwa/assets/${decodeURIComponent(rolePileUrl.pathname.slice("/assets/ww/".length))}` : "";
    const luckdrawName = typeof detail?.live2d === "string" ? detail.live2d.toLowerCase().replace(/[^a-z0-9_-]/g, "") : "";
    const luckdraw = luckdrawName ? {
        skeleton: `/wuwa/assets/luckdraw/${luckdrawName}/${luckdrawName}.skel`,
        atlas: `/wuwa/assets/luckdraw/${luckdrawName}/${luckdrawName}.atlas`,
    } : undefined;
    return { icon: rolePile || local[0] || "", gallery: [...new Set([...(rolePile ? [rolePile] : []), ...local])], luckdraw };
}

const upstreamManifest = await fetchJson(`${baseUrl}/manifest.json`);
const version = upstreamManifest?.[gameKey]?.[requestedVersion];
if (typeof version !== "string" || !version) throw new Error(`Nanoka manifest has no Wuthering Waves ${requestedVersion} version`);
console.log(`Fetching Wuthering Waves ${version} (${requestedVersion}) from Nanoka`);

const records = {};
for (const category of categories) {
    records[category] = await fetchJson(`${baseUrl}/${gameKey}/${version}/${category}.json`);
    console.log(`${category}: ${Object.keys(records[category]).length} records`);
}

const detailJobs = [];
for (const category of categories) for (const id of Object.keys(records[category])) for (const lang of locales) detailJobs.push({ category, id, lang });
const fetchedDetails = new Map();
const failedMonsterDetails = [];
let completed = 0;
await pool(detailJobs, 10, async ({ category, id, lang }) => {
    const url = `${baseUrl}/${gameKey}/${version}/${lang}/${category}/${id}.json`;
    try { fetchedDetails.set(`${category}/${lang}/${id}`, await fetchJson(url)); }
    catch (error) {
        if (category === "monster") {
            failedMonsterDetails.push({ id, lang, error: String(error) });
            fetchedDetails.set(`${category}/${lang}/${id}`, null);
        } else {
            if (lang === "en") throw error;
            fetchedDetails.set(`${category}/${lang}/${id}`, null);
        }
    }
    completed += 1;
    if (completed % 200 === 0 || completed === detailJobs.length) console.log(`details ${completed}/${detailJobs.length}`);
});
if (failedMonsterDetails.length) {
    const failures = failedMonsterDetails.map(({ id, lang, error }) => `  ${lang}/monster/${id}: ${error}`).join("\n");
    throw new Error(`Failed to fetch ${failedMonsterDetails.length} monster details:\n${failures}`);
}

const resourceMap = new Map();
for (const category of categories) {
    for (const [id, entry] of Object.entries(records[category])) {
        const detail = fetchedDetails.get(`${category}/en/${id}`);
        for (const [url, parsed] of collectAssets(entry).entries()) resourceMap.set(url, parsed);
        for (const [url, parsed] of collectAssets(detail).entries()) resourceMap.set(url, parsed);
        if (category === "character" && typeof detail?.live2d === "string") {
            const name = detail.live2d.toLowerCase().replace(/[^a-z0-9_-]/g, "");
            if (name) for (const extension of ["skel", "atlas", "webp"]) {
                const url = new URL(`/assets/ww/luckdraw/${name}/${name}.${extension}`, baseUrl);
                resourceMap.set(url.href, url);
            }
        }
        for (const value of [entry?.background, entry?.icon]) {
            const url = assetUrl(value);
            if (url) resourceMap.set(url.href, url);
        }
    }
}
const guideElementAssets = Object.values(elements).map((element) => ({
    element,
    url: `https://wutheringwaves.gamearchive.fyi/wuwa-returner-guide-img/element-${element}.webp`,
}));

const stageRoot = path.join(outputRoot, `.update-${process.pid}`);
const stageData = path.join(stageRoot, "data");
const stageAssets = path.join(stageRoot, "assets");
await rm(stageRoot, { recursive: true, force: true });
await mkdir(stageData, { recursive: true });
await mkdir(stageAssets, { recursive: true });
let downloaded = 0;
const failedAssets = [];
await pool([...resourceMap.values()], 12, async (url) => {
    const relative = decodeURIComponent(url.pathname.slice("/assets/ww/".length));
    const destination = path.resolve(stageAssets, relative);
    if (!destination.startsWith(`${stageAssets}${path.sep}`)) return;
    try {
        const response = await fetchResponse(url.href);
        await mkdir(path.dirname(destination), { recursive: true });
        await writeFile(destination, Buffer.from(await response.arrayBuffer()));
        downloaded += 1;
    } catch (error) { failedAssets.push({ url: url.href, error: String(error) }); }
});
const failedLuckdrawAssets = failedAssets.filter(({ url }) => /\/assets\/ww\/luckdraw\//i.test(url));
if (failedLuckdrawAssets.length) {
    const failures = failedLuckdrawAssets.map(({ url, error }) => `  ${url}: ${error}`).join("\n");
    await rm(stageRoot, { recursive: true, force: true });
    throw new Error(`Failed to fetch ${failedLuckdrawAssets.length} Luckdraw model assets:\n${failures}`);
}
for (const { element, url } of guideElementAssets) {
    try {
        const response = await fetchResponse(url);
        await mkdir(path.join(stageAssets, "elements"), { recursive: true });
        await writeFile(path.join(stageAssets, "elements", `element-${element}.webp`), Buffer.from(await response.arrayBuffer()));
        downloaded += 1;
    } catch (error) { failedAssets.push({ url, error: String(error) }); }
}

const categoryCounts = {};
for (const category of categories) {
    categoryCounts[category] = Object.keys(records[category]).length;
    const stagedIndex = {};
    for (const [id, entry] of Object.entries(records[category])) {
        const detail = fetchedDetails.get(`${category}/en/${id}`);
        stagedIndex[id] = { ...entry, _local: imageRecord(entry, detail) };
        for (const lang of locales) {
            const localized = fetchedDetails.get(`${category}/${lang}/${id}`);
            if (!localized) continue;
            const detailDir = path.join(stageData, category, lang);
            await mkdir(detailDir, { recursive: true });
            await writeFile(path.join(detailDir, `${id}.json`), `${JSON.stringify(localized)}\n`);
        }
    }
    await writeFile(path.join(stageData, `${category}.json`), `${JSON.stringify(stagedIndex)}\n`);
}
const manifest = { game: "ww", version, source: "https://ww.nanoka.cc", updatedAt: new Date().toISOString(), locales, categories: categoryCounts, imageCount: downloaded, failedAssets };
await writeFile(path.join(stageData, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

await mkdir(outputRoot, { recursive: true });
await rm(dataRoot, { recursive: true, force: true });
await cp(stageData, dataRoot, { recursive: true });
await rm(assetRoot, { recursive: true, force: true });
await cp(stageAssets, assetRoot, { recursive: true });
await rm(stageRoot, { recursive: true, force: true });
console.log(`Saved Nanoka Wuthering Waves ${version}: ${Object.values(categoryCounts).reduce((sum, count) => sum + count, 0)} records, ${downloaded} images, ${failedAssets.length} unavailable images.`);
