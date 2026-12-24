import { readdirSync, readFileSync, mkdirSync, writeFileSync, existsSync, unlinkSync } from "node:fs";
import path from "node:path";
import { brotliDecompressSync, gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceData = process.argv[2] ?? path.join(frontendRoot, "data");
const outputData = path.join(frontendRoot, "public", "hsr", "data");
let converted = 0;

for (const requiredFile of ["metadata_core.json.br", "avatar_index.json.br"]) {
    if (!existsSync(path.join(sourceData, requiredFile)) && !existsSync(path.join(sourceData, requiredFile.replace(/\.br$/, "")))) {
        throw new Error(`Required HSR data file is missing: ${requiredFile}`);
    }
}

function visit(directory, prefix = "") {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (entry.name.startsWith(".")) continue;
        const source = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            visit(source, `${prefix}${entry.name}_`);
            continue;
        }

        const compressed = entry.name.endsWith(".json.br");
        const plain = entry.name.endsWith(".json");
        if (!compressed && !plain) continue;

        const baseName = entry.name.replace(/\.json(?:\.br)?$/, "");
        const sourceBytes = readFileSync(source);
        const jsonBytes = compressed ? brotliDecompressSync(sourceBytes) : sourceBytes;
        const output = path.join(outputData, `${prefix}${baseName}.json.bin`);
        const previousGzip = path.join(outputData, `${prefix}${baseName}.json.gz`);
        mkdirSync(path.dirname(output), { recursive: true });
        writeFileSync(output, gzipSync(jsonBytes, { level: 9 }));
        if (existsSync(previousGzip)) unlinkSync(previousGzip);
        converted += 1;
    }
}

visit(sourceData);
console.log(`Imported ${converted} HSR data files to ${outputData}`);
