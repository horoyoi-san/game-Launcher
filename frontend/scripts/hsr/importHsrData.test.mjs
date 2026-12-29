import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { brotliCompressSync } from "node:zlib";

const importer = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../import-hsr-data.mjs");
function fixture(run) {
  const dir = mkdtempSync(path.join(tmpdir(), "hsr-import-test-"));
  try {
    writeFileSync(path.join(dir, "metadata_core.json.br"), brotliCompressSync(Buffer.from("{}")));
    writeFileSync(path.join(dir, "avatar_index.json"), "{}");
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const dryRun = (dir) => spawnSync(process.execPath, [importer, dir, "--dry-run"], { encoding: "utf8" });

test("updater cache is excluded from conversion", () => fixture((dir) => {
  mkdirSync(path.join(dir, "nanoka"));
  writeFileSync(path.join(dir, "nanoka", "cache.json"), "not JSON");
  const result = dryRun(dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /2 sources/);
}));

test("invalid JSON and duplicate output names are rejected", () => {
  fixture((dir) => {
    writeFileSync(path.join(dir, "bad.json"), "{");
    const result = dryRun(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Invalid HSR source/);
  });
  fixture((dir) => {
    writeFileSync(path.join(dir, "avatar_index.json.br"), brotliCompressSync(Buffer.from("{}")));
    const result = dryRun(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Multiple source files/);
  });
});
