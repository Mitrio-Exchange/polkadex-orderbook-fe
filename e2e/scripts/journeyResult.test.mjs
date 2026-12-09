import { test } from "node:test";
import assert from "node:assert/strict";
import { journeyResult } from "./journeyResult.mjs";

const complete = { expected: 37, unexpected: 0, skipped: 0, flaky: 0 };
test("reports completed cases", () => assert.equal(journeyResult({ stats: complete, errors: [] }), 37));
for (const override of [{expected: 0}, {skipped: 1}, {flaky: 1}, {unexpected: 1}, {expected: undefined}]) {
  test("rejects incomplete run " + Object.keys(override) + String(Object.values(override)), () =>
    assert.throws(() => journeyResult({ stats: {...complete, ...override}, errors: [] })));
}
test("rejects a runner failure", () => assert.throws(() => journeyResult({stats: complete, errors: [{}]})));
