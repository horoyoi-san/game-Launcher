import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { planHsrCleanup } from "./cleanupHsrData.mjs";

function fixture() {
    const root = mkdtempSync(path.join(tmpdir(), "hsr-cleanup-"));
    const write = (name, content) => {
        const file = path.join(root, name);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, content);
    };
    write("data/metadata_core.json", "{}");
    for (const category of ["aa", "as", "lightcone", "moc", "monster", "pf", "relic"]) {
        for (const version of ["4.8.51", "4.8.52", "4.9"]) {
            const dir = `data/nanoka/${category}/${version}`;
            write(`${dir}/ids.json`, '["1"]');
            write(`${dir}/index.json`, "{}");
            write(`${dir}/1.json`, "{}");
            write(`${dir}/notes.txt`, "keep");
        }
    }
    for (const name of ["maze", "monster", "odyssey", "peak"]) {
        write(`public/hsr/data/nanoka_collection_${name}.json.bin`, gzipSync('{"sourceVersion":"4.8.52"}'));
    }
    write("public/hsr/data/nanoka_moc_4.8.51_1.json.bin", gzipSync("{}"));
    write("public/hsr/data/untracked.json.bin", gzipSync("{}"));
    return { root, write };
}

test("plans only recognized old caches and obsolete generated bundles", () => {
    const { root } = fixture();
    try {
        const plan = planHsrCleanup(root);
        assert.equal(plan.files.length, 22);
        assert.ok(plan.files.every(file => !file.includes("4.8.52") && !file.includes("4.9") && !file.endsWith("notes.txt")));
        assert.ok(plan.files.some(file => file.endsWith("nanoka_moc_4.8.51_1.json.bin")));
        assert.ok(existsSync(plan.files[0]), "planning must not delete files");
    } finally { rmSync(root, { recursive: true, force: true }); }
});

test("refuses cleanup with an incomplete active cache", () => {
    const { root } = fixture();
    try {
        rmSync(path.join(root, "data/nanoka/moc/4.8.52/1.json"));
        assert.throws(() => planHsrCleanup(root), /Incomplete active cache/);
    } finally { rmSync(root, { recursive: true, force: true }); }
});

test("preserves runtime bundles even when absent from the source manifest", () => {
    const { root, write } = fixture();
    try {
        write("data/.hsr-bundle-manifest.json", JSON.stringify(["moc.json.bin", "avatar_detail_1001.json.bin", "unused.json.bin"]));
        for (const name of ["moc", "avatar_detail_1001", "unused"]) {
            write(`public/hsr/data/${name}.json.bin`, gzipSync("{}"));
        }
        const files = planHsrCleanup(root).files.map(file => path.basename(file));
        assert.ok(files.includes("unused.json.bin"));
        assert.ok(!files.includes("moc.json.bin"));
        assert.ok(!files.includes("avatar_detail_1001.json.bin"));
    } finally { rmSync(root, { recursive: true, force: true }); }
});
