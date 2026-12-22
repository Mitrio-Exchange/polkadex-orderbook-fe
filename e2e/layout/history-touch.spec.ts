import { readFile } from "node:fs/promises";
import { expect, test, type Locator } from "@playwright/test";
import { SHELL } from "../../src/copy/shell";
import vector from "../../src/venue/fixtures/outcomes-vectors.json" with { type: "json" };
import health from "../../src/lib/indexer/fixtures/health.json" with { type: "json" };

test.use({ hasTouch: true, viewport: { width: 320, height: 800 } });

async function expectTouchTarget(control: Locator) {
  await expect(control).toBeVisible();
  const rect = await control.boundingBox();
  expect(rect!.width).toBeGreaterThanOrEqual(44);
  expect(rect!.height).toBeGreaterThanOrEqual(44);
  expect(rect!.x).toBeGreaterThanOrEqual(0);
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(await control.page().evaluate(() => document.documentElement.clientWidth));
}

test("past order lookup has reachable touch targets and submits by keyboard", async ({ page }) => {
  await page.route("**/layout-order-index", route => route.fulfill({ json: { data: { ...health.data,
    venueOrders: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } } } }));
  await page.goto("/e2e/layout/index.html?waitingOutcome");
  const input = page.getByLabel("Order ID");
  const submit = page.getByRole("button", { name: "Check past order" });
  await input.fill("21");
  await input.press("Tab");
  await expect(submit).toBeFocused();
  await expectTouchTarget(submit);
  await expectTouchTarget(input);
  const field = (await input.boundingBox())!;
  const button = (await submit.boundingBox())!;
  expect(field.y + field.height <= button.y || field.x + field.width <= button.x).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page.getByText("The index has no match for this order. Check the order ID and pair, then try again.")).toBeVisible();
  await expect(submit).toBeFocused({ timeout: 1500 });
  await expect(submit).toHaveAccessibleDescription(/check the order ID and pair/i);
  await page.keyboard.press("Shift+Tab");
  await expect(input).toBeFocused();
});

test("transfer index report has a reachable touch target and downloads by keyboard", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?deposits&indexOnly");
  const save = page.getByRole("button", { name: "Save index read details" });
  await expectTouchTarget(save);
  for (let step = 0; step < 30 && !await save.evaluate(el => el === document.activeElement); step++) {
    await page.keyboard.press("Tab");
  }
  await expect(save).toBeFocused();
  const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
  const [header, row] = (await readFile((await download.path())!, "utf8")).trim().split("\r\n");
  const columns = header.split(",");
  expect(row.split(",")[columns.indexOf("Index matches")]).toBe("0");
  expect(row.split(",")[columns.indexOf("Matching transfers")]).toBe("");
});

test("a tablet user can find a wallet record and move between its file controls", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 });
  const anchor = { snapshotId: "47", blockNumber: "300", finalizedHeight: "500", finalizedHash: "0x" + "ab".repeat(32),
    outcomesRoot: vector.outcomes_root, status: "accepted", governance: false };
  await page.route("**/layout-record-list", route => route.fulfill({ json: { first: "47", last: "40",
    finalizedHeight: anchor.finalizedHeight, finalizedHash: anchor.finalizedHash, records: [anchor] } }));
  await page.route("**/layout-network-record", route => route.fulfill({ json: { ...anchor,
    archiveUrl: new URL("/layout-archive", route.request().url()).href } }));
  await page.route("**/layout-archive/snapshots/47/outcomes.scale", route =>
    route.fulfill({ body: Buffer.from(vector.outcomes_scale.slice(2), "hex"), contentType: "application/octet-stream" }));
  await page.goto("/e2e/layout/index.html?orders&signed&date=1700000021000");
  const find = page.getByRole("button", { name: "Find network records" });
  await expectTouchTarget(find);
  await find.tap();
  const choose = page.getByRole("button", { name: "Read record 47" });
  await expectTouchTarget(choose);
  await choose.tap();
  const current = page.getByLabel("Network record number");
  await expect(current).toHaveValue("47");
  const earlier = page.getByLabel("Earlier record number");
  await expectTouchTarget(current);
  await expectTouchTarget(earlier);
  await earlier.fill("44");
  await earlier.press("Tab");
  const read = page.getByRole("button", { name: "Read earlier order terms" });
  await expect(read).toBeFocused();
  await expectTouchTarget(read);
});

for (const [path, label] of [
  ["waitingOutcome", "Check past order"],
  ["withdrawals&indexOnly", "Save index read details"],
]) {
  test(`the ${label} label follows large text and stays within 320 CSS pixels`, async ({ page }) => {
    const control = page.getByRole("button", { name: label });
    const fontSize = () => control.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    await page.goto("/e2e/layout/index.html?" + path);
    const normal = await fontSize();
    for (const scale of [2, 4]) {
      await page.goto(`/e2e/layout/index.html?${path}&text=${scale * 100}`);
      if (scale === 2) {
        const header = page.getByRole("banner");
        await expectTouchTarget(header.getByRole("button", { name: SHELL.openMenu, exact: true }));
      }
      await expectTouchTarget(control);
      expect(await fontSize()).toBeGreaterThanOrEqual(normal * scale - 0.1);
      expect(await control.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      if (path === "waitingOutcome") await expectTouchTarget(page.getByLabel("Order ID"));
    }
  });
}

test("shows and hides waiting trades from the keyboard on a touch phone", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?follow");
  const show = page.getByRole("button", { name: "Show waiting trades" });
  await expectTouchTarget(show);
  await show.focus();
  await page.keyboard.press("Enter");
  const hide = page.getByRole("button", { name: "Hide waiting trades" });
  await expect(hide).toBeFocused();
  await expect(hide).toHaveAttribute("aria-expanded", "true");
  await expectTouchTarget(hide);
  await page.keyboard.press("Space");
  await expect(show).toHaveAttribute("aria-expanded", "false");
});

test("follows a waiting order by touch and keeps it after reload on a touch phone", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?follow");
  const show = page.getByRole("button", { name: "Show waiting trades" });
  await show.tap();
  const item = page.getByRole("group", { name: "Trade 23" });
  const follow = item.getByRole("button", { name: "Follow order" });
  await expectTouchTarget(follow);
  await follow.tap();
  await page.reload();
  await show.tap();
  await expect(page.getByText("Followed order 23")).toBeVisible();
});

test("forgets a saved order by keyboard after it leaves the list on a touch phone", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?follow");
  const show = page.getByRole("button", { name: "Show waiting trades" });
  await show.tap();
  await page.getByRole("group", { name: "Trade 23" }).getByRole("button", { name: "Follow order" }).tap();
  await page.goto("/e2e/layout/index.html?follow&gone");
  await show.tap();
  await expect(page.getByRole("group", { name: "Trade 23" })).toHaveCount(0);
  const forget = page.getByRole("button", { name: "Forget order" });
  await expectTouchTarget(forget);
  await forget.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Hide waiting trades" })).toBeFocused();
  await page.reload();
  await show.tap();
  await expect(page.getByText("Followed order 23")).toHaveCount(0);
});

test("saved order actions grow with the reader's text size and fit on a touch phone", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?follow");
  const show = page.getByRole("button", { name: "Show waiting trades" });
  await show.tap();
  await page.getByRole("group", { name: "Trade 23" }).getByRole("button", { name: "Follow order" }).tap();
  const actions = ["Use order 23", "Forget order"].map(name => page.getByRole("button", { name }));
  const sizes = () => Promise.all(actions.map(action => action.evaluate(el => parseFloat(getComputedStyle(el).fontSize))));
  await expect(actions[0]).toBeVisible();
  const normal = await sizes();
  await expectTouchTarget(actions[0]);
  for (const scale of [2, 4]) {
    await page.goto(`/e2e/layout/index.html?follow&gone&text=${scale * 100}`);
    await show.tap();
    const enlarged = await sizes();
    for (const [index, action] of actions.entries()) {
      expect(enlarged[index]).toBeGreaterThanOrEqual(normal[index] * scale - 0.1);
      await expectTouchTarget(action);
      expect(await action.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    }
  }
});
