import test from "node:test";
import assert from "node:assert/strict";
import { enrichNanokaIndex, mergeNanokaNames } from "./nanokaNames.mjs";

test("empty source names preserve existing translations", () => {
  const original = { en: "Existing", th: "ชื่อ", jp: "日本語" };
  assert.deepEqual(mergeNanokaNames(original, { en: "", ja: null, zh: "中文" }), {
    ...original, cn: "中文", cht: "中文",
  });
  assert.deepEqual(original, { en: "Existing", th: "ชื่อ", jp: "日本語" });
});

test("live names fill only missing latest index values for matching IDs", async () => {
  const latest = { 1: { en: null, zh: "最新", id: 1 }, 2: { en: "New", id: 2 } };
  const manifest = { hsr: { latest: "4.8.52", live: "4.8" } };
  const result = await enrichNanokaIndex(latest, "maze_extra.json", manifest, async (url) => {
    assert.match(url, /\/4\.8\/maze_extra\.json$/);
    return { 1: { en: "Live", zh: "旧" }, 2: { en: "Old" }, 3: { en: "Absent" } };
  });
  assert.equal(result[1].en, "Live");
  assert.equal(result[1].zh, "最新");
  assert.equal(result[2].en, "New");
  assert.equal(result[3], undefined);
  assert.equal(latest[1].en, null);
});
