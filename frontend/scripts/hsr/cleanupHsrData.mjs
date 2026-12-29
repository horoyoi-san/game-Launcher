import { readdirSync, readFileSync, writeFileSync, lstatSync, unlinkSync, rmdirSync, existsSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectHsrSources } from "./bundleSources.mjs";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const categories = ["aa", "as", "lightcone", "moc", "monster", "pf", "relic"];
const versionPattern = /^\d+\.\d+(?:\.\d+)?(?:\+\d+)?$/;
const cacheFile = /^(?:index|ids|\d+(?:\.(?:en|zh|ja|ko))?)\.json$/;
const legacyBundle = /^nanoka_(?:aa|as|lightcone|moc|monster|pf|relic)_\d+\.\d+(?:\.\d+)?(?:\+\d+)?_(?:index|ids|\d+(?:\.(?:en|zh|ja|ko))?)\.json\.bin$/;
const safeBundle = /^[a-zA-Z0-9_.-]+\.json\.bin$/;
// Runtime datasets can still be requested even if their source was removed.
const runtimeBundles = new Set(["metadata_core", "metadata_stage", "avatar_index", "lightcone", "relic",
    "monster", "as", "pf", "moc", "peak", "changelog", "nanoka_collection_maze",
    "nanoka_collection_monster", "nanoka_collection_odyssey", "nanoka_collection_peak"]
    .map(name => `${name}.json.bin`));
const usedAtRuntime = name => runtimeBundles.has(name) || /^avatar_detail_\d+\.json\.bin$/.test(name);
const regularFile = file => existsSync(file) && lstatSync(file).isFile();
const realDirectory = dir => existsSync(dir) && lstatSync(dir).isDirectory();
const readJson = file => JSON.parse(readFileSync(file, "utf8"));

function compareVersions(a, b) {
    const parts = value => value.split(/[.+]/).map(Number);
    const left = parts(a), right = parts(b);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        const difference = (left[i] ?? 0) - (right[i] ?? 0);
        if (difference) return Math.sign(difference);
    }
    return 0;
}

// The active collections and every active cache must exist before any deletion.
export function planHsrCleanup(root) {
    const data = path.join(root, "data");
    const bundles = path.join(root, "public/hsr/data");
    const sources = collectHsrSources(data);
    const versions = ["maze", "monster", "odyssey", "peak"].map(name => {
        const file = path.join(bundles, `nanoka_collection_${name}.json.bin`);
        return JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")).sourceVersion;
    });
    const version = versions[0];
    if (!versionPattern.test(version ?? "") || versions.some(value => value !== version)) {
        throw new Error("Collection versions differ or are missing. Cleanup skipped.");
    }
    const cacheRoot = path.join(data, "nanoka");
    if (!realDirectory(cacheRoot)) throw new Error("Missing Nanoka cache directory");
    const files = new Set();
    const oldDirectories = [];
    for (const category of categories) {
        const categoryDir = path.join(cacheRoot, category);
        const currentDir = path.join(categoryDir, version);
        if (!realDirectory(categoryDir) || !realDirectory(currentDir)) throw new Error(`Missing active cache: ${category}/${version}`);
        const ids = readJson(path.join(currentDir, "ids.json"));
        if (!Array.isArray(ids) || !ids.length || !regularFile(path.join(currentDir, "index.json")) ||
            ids.some(id => !/^\d+$/.test(String(id)) || !regularFile(path.join(currentDir, `${id}.json`)))) {
            throw new Error(`Incomplete active cache: ${category}/${version}`);
        }
        for (const entry of readdirSync(categoryDir, { withFileTypes: true })) {
            if (!entry.isDirectory() || !versionPattern.test(entry.name) || compareVersions(entry.name, version) >= 0) continue;
            const dir = path.join(categoryDir, entry.name);
            oldDirectories.push(dir);
            for (const file of readdirSync(dir, { withFileTypes: true })) {
                if (file.isFile() && cacheFile.test(file.name)) files.add(path.join(dir, file.name));
            }
        }
    }
    const manifestPath = path.join(data, ".hsr-bundle-manifest.json");
    const previous = existsSync(manifestPath) ? readJson(manifestPath) : [];
    if (!Array.isArray(previous)) throw new Error("Invalid HSR bundle manifest");
    for (const entry of readdirSync(bundles, { withFileTypes: true })) {
        if (!entry.isFile() || sources.has(entry.name) || usedAtRuntime(entry.name)) continue;
        // Older imports accidentally bundled raw Nanoka cache files. They are
        // excluded by the current importer and are not loaded by the app.
        if (legacyBundle.test(entry.name) || previous.includes(entry.name) && safeBundle.test(entry.name)) {
            files.add(path.join(bundles, entry.name));
        }
    }
    return { version, files: [...files], oldDirectories, manifestPath, bundleNames: [...sources.keys()].sort() };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    const args = new Set(process.argv.slice(2));
    for (const arg of args) if (!["--apply", "--dry-run"].includes(arg)) throw new Error(`Unknown option: ${arg}`);
    if (args.has("--apply") && args.has("--dry-run")) throw new Error("Choose --apply or --dry-run");
    const verification = spawnSync(process.execPath, [path.join(frontendRoot, "scripts/import-hsr-data.mjs"), "--verify"],
        { cwd: frontendRoot, stdio: "inherit" });
    if (verification.error) throw verification.error;
    if (verification.status !== 0) throw new Error("Bundle verification failed. Cleanup skipped.");
    const plan = planHsrCleanup(frontendRoot);
    const bytes = plan.files.reduce((sum, file) => sum + statSync(file).size, 0);
    console.log(`HSR cleanup: active ${plan.version}, ${plan.files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MiB`);
    if (!args.has("--apply")) {
        console.log("Preview only. Use --apply to remove these generated files.");
    } else {
        for (const file of plan.files) if (regularFile(file)) unlinkSync(file);
        for (const dir of plan.oldDirectories) if (realDirectory(dir) && !readdirSync(dir).length) rmdirSync(dir);
        writeFileSync(plan.manifestPath, `${JSON.stringify(plan.bundleNames, null, 2)}\n`);
        console.log("Generated HSR data cleanup complete.");
    }
}
