// What the UX check reads in this repository.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkText } from "./ux-check.mjs";
import settings from "./ux-check.config.mjs";

test("this app's settings: its screens are read, its token file is where colours live, no gradients", () => {
  const { files, skip, tokens, gradients } = settings;
  for (const path of ["src/index.css", "src/pages/Trade.tsx", "src/copy/keyLock.ts", "index.html"]) assert.ok(files.test(path) && !skip.test(path), path);
  for (const path of ["src/pages/Trade.test.tsx", "src/copy/check.ts", "docs/UX.md", "design/a.html"]) assert.ok(!files.test(path) || skip.test(path), path);
  assert.deepEqual(tokens, ["src/index.css", "src/lib/chart/theme.ts"]);
  assert.equal(gradients, "none");
  assert.equal(checkText("src/index.css", readFileSync(new URL("../src/index.css", import.meta.url), "utf8"), settings).length, 0);
});
