import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { brotliDecompressSync, gzipSync, gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { collectHsrSources } from "./hsr/bundleSources.mjs";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
for (const flag of flags) {
    if (!["--verify", "--dry-run"].includes(flag)) throw new Error(`Unknown option: ${flag}`);
}
const sources = args.filter((arg) => !arg.startsWith("--"));
if (sources.length > 1) throw new Error("Provide at most one source directory");
const sourceData = sources[0] ? path.resolve(sources[0]) : path.join(frontendRoot, "data");
const outputData = path.join(frontendRoot, "public", "hsr", "data");

for (const required of ["metadata_core", "avatar_index"]) {
    if (![".json.br", ".json"].some((ext) => existsSync(path.join(sourceData, required + ext)))) {
        throw new Error(`Required HSR data file is missing: ${required}`);
    }
}

const files = collectHsrSources(sourceData);
// Validate every source before writing any output.
const prepared = [];
for (const [name, { source, compressed }] of files) {
    try {
        const bytes = readFileSync(source);
        const json = compressed ? brotliDecompressSync(bytes) : bytes;
        JSON.parse(json.toString("utf8"));
        prepared.push({ name, json });
    } catch (error) {
        throw new Error(`Invalid HSR source ${source}: ${error.message}`);
    }
}

let written = 0, unchanged = 0, invalid = 0;
for (const { name, json } of prepared) {
    const output = path.join(outputData, name);
    let matches = false;
    if (existsSync(output)) {
        try { matches = gunzipSync(readFileSync(output)).equals(json); }
        catch { /* A damaged bundle is replaced during conversion. */ }
    }
    if (matches) { unchanged++; continue; }
    if (flags.has("--verify")) {
        console.error(`Missing or different bundle: ${name}`);
        invalid++;
    } else if (!flags.has("--dry-run")) {
        mkdirSync(path.dirname(output), { recursive: true });
        const packed = gzipSync(json, { level: 9 });
        if (!gunzipSync(packed).equals(json)) throw new Error(`Gzip verification failed: ${name}`);
        writeFileSync(output, packed);
        written++;
    }
}
console.log(`HSR conversion: ${prepared.length} sources, ${unchanged} unchanged, ${written} written, ${invalid} mismatched.`);
if (flags.has("--dry-run")) console.log("Dry run: no files were written.");
if (invalid) process.exitCode = 1;
