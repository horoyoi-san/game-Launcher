import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const updaterArgs = args.filter(arg => arg !== "--no-cleanup");
const updaters = [
    "scripts/hsr/updateCharacterDataFromNanoka.mjs",
    ...["lightcone", "relic", "monster", "moc", "pf", "as", "aa"].map(
        (category) => `scripts/hsr/updateNanokaData.mjs:${category}`
    ),
];

for (const updater of updaters) {
    const [script, category] = updater.split(":");
    const result = spawnSync(
        process.execPath,
        [path.join(frontendRoot, script), ...(category ? [category] : []), ...updaterArgs, "--refresh-source-cache"],
        { cwd: frontendRoot, stdio: "inherit" }
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

const collections = spawnSync(
    process.execPath,
    [path.join(frontendRoot, "scripts/hsr/updateNanokaCollections.mjs"),
        ...args.filter((arg) => arg === "--dry-run" || arg.startsWith("--version="))],
    { cwd: frontendRoot, stdio: "inherit" }
);
if (collections.error) throw collections.error;
if (collections.status !== 0) process.exit(collections.status ?? 1);

if (dryRun) {
    console.log("Dry run complete; bundled HSR assets were not changed.");
} else {
    const result = spawnSync(
        process.execPath,
        [path.join(frontendRoot, "scripts/import-hsr-data.mjs")],
        { cwd: frontendRoot, stdio: "inherit" }
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
    if (!args.includes("--no-cleanup")) {
        const cleanup = spawnSync(process.execPath, [path.join(frontendRoot, "scripts/hsr/cleanupHsrData.mjs"), "--apply"],
            { cwd: frontendRoot, stdio: "inherit" });
        if (cleanup.error) throw cleanup.error;
        if (cleanup.status !== 0) process.exit(cleanup.status ?? 1);
    }
}
