import test from "node:test";
import assert from "node:assert/strict";
import { parseNanokaJson } from "./losslessJson.mjs";

test("large IDs remain exact while strings and ordinary numbers are unchanged", () => {
  const value = parseNanokaJson('{"id":7086853316639384589,"text":"id 7086853316639384589","level":12,"ratio":0.25}');
  assert.equal(value.id, "7086853316639384589");
  assert.equal(value.text, "id 7086853316639384589");
  assert.equal(value.level, 12);
  assert.equal(value.ratio, 0.25);
});
