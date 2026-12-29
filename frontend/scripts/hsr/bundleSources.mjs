import { readdirSync } from "node:fs";
import path from "node:path";

// Keep the source-to-bundle mapping shared with cleanup.
export function collectHsrSources(sourceData) {
    const files = new Map();
    function visit(directory, prefix = "") {
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
            if (entry.name.startsWith(".")) continue;
            const source = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                if (directory === sourceData && entry.name === "nanoka") continue;
                visit(source, `${prefix}${entry.name}_`);
                continue;
            }
            if (!entry.isFile() || !/\.json(?:\.br)?$/.test(entry.name)) continue;
            const name = `${prefix}${entry.name.replace(/\.json(?:\.br)?$/, "")}.json.bin`;
            if (files.has(name)) throw new Error(`Multiple source files map to ${name}`);
            files.set(name, { source, compressed: entry.name.endsWith(".json.br") });
        }
    }
    visit(sourceData);
    return files;
}
