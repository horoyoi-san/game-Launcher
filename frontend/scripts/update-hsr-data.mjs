import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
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
        [path.join(frontendRoot, script), ...(category ? [category] : []), ...args, "--refresh-source-cache"],
        { cwd: frontendRoot, stdio: "inherit" }
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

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
}
