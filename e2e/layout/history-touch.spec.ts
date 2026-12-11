import { readFile } from "node:fs/promises";
import { expect, test, type Locator } from "@playwright/test";
import health from "../../src/lib/indexer/fixtures/health.json" with { type: "json" };

test.use({ hasTouch: true, viewport: { width: 320, height: 800 } });

async function expectTouchTarget(control: Locator) {
  await expect(control).toBeVisible();
  const rect = await control.boundingBox();
  expect(rect!.width).toBeGreaterThanOrEqual(44);
  expect(rect!.height).toBeGreaterThanOrEqual(44);
  expect(rect!.x).toBeGreaterThanOrEqual(0);
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(320);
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
  await expect(page.getByText("The index has no match for this order.")).toBeVisible();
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
