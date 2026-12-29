import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { deriveOdysseyConfig, emptyOdysseyConfig } from "../../src/pages/hsr-app/helper/odysseyConfig.ts";

const bundle = fileURLToPath(new URL("../../public/hsr/data/nanoka_collection_odyssey.json.bin", import.meta.url));
const collection = JSON.parse(gunzipSync(readFileSync(bundle)).toString("utf8"));
const event = Object.values(collection.details)[0].en;

test("derives the selected Odyssey stage, waves and buffs from bundled data", () => {
    const level = event.difficulty[1].level[1];
    const encounter = level.event_id_list[0];
    const fortune = event.fortune[0].id, benediction = event.benediction[0].id;
    const config = deriveOdysseyConfig({ ...emptyOdysseyConfig, event_id: event.id,
        difficulty_id: event.difficulty[1].id, level_id: level.id, stage_id: encounter.stage_id,
        fortune_ids: [fortune, 999999999], benediction_ids: [benediction], cycle_count: 12 }, event);
    assert.equal(config.stage_id, encounter.stage_id);
    assert.equal(config.cycle_count, 12);
    assert.deepEqual(config.fortune_ids, [fortune]);
    assert.ok(config.blessings.some(buff => buff.id === fortune));
    assert.ok(config.blessings.some(buff => buff.id === benediction));
    assert.deepEqual(config.monsters.map(wave => wave.map(mon => mon.monster_id)),
        encounter.monster_list.map(wave => Object.values(wave).filter(id => Number.isSafeInteger(id) && id > 0)));
    assert.ok(config.monsters.flat().every(mon => mon.level === encounter.level && mon.amount === 1));
    assert.equal(deriveOdysseyConfig(config, event), config);
});

test("falls back to a valid stage and clears unknown effects", () => {
    const config = deriveOdysseyConfig({ ...emptyOdysseyConfig, difficulty_id: -1, level_id: -1,
        stage_id: -1, fortune_ids: [-1], benediction_ids: [-1] }, event);
    assert.equal(config.difficulty_id, event.difficulty[0].id);
    assert.equal(config.stage_id, event.difficulty[0].level[0].event_id_list[0].stage_id);
    assert.deepEqual(config.fortune_ids, []);
    assert.deepEqual(config.benediction_ids, []);
});
