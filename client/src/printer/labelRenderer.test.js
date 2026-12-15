import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLabelData, getLabelRasterSize } from "./labelRenderer.js";

test("creates model-resolution portrait rasters aligned to the printer byte width", () => {
  assert.deepEqual(getLabelRasterSize(300), { width: 352, height: 472 });
  assert.deepEqual(getLabelRasterSize(203), { width: 240, height: 320 });
  assert.equal(352 % 8, 0);
  assert.equal(240 % 8, 0);
  assert.ok(352 <= 576);
});

test("does not invent missing creation values", () => {
  assert.throws(() => assertLabelData({ creationName: "", creationNumber: "123" }), /nom de création est absent/);
  assert.throws(() => assertLabelData({ creationName: "Rose", creationNumber: "" }), /numéro de création est absent/);
  assert.doesNotThrow(() => assertLabelData({ creationName: "Rose", creationNumber: "123" }));
});
