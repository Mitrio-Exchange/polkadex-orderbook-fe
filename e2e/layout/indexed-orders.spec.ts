import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import health from "../../src/lib/indexer/fixtures/health.json" with { type: "json" };
import orders from "../../src/lib/indexer/fixtures/myOrders.json" with { type: "json" };

for (const [width, text] of [[320, 200], [1280, 100]]) {
  test(`indexed order details fit at ${width}px and ${text}% text`, async ({ page }) => {
    const first = orders.data.venueOrders.nodes[0];
    const reason = "x".repeat(120);
    const lots = "340282366920938463463374607431768211455";
    await page.route("**/layout-order-index", async route => {
      const { query } = route.request().postDataJSON();
      const data = query.includes("venueOrders") ? {
        ...health.data, venueOrders: { nodes: [{ ...first, lots, reason }], pageInfo: { hasNextPage: false, endCursor: "one" } },
      } : health.data;
      await route.fulfill({ json: { data } });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?orders&text=${text}`);
    await page.getByRole("button", { name: "Read indexed orders for these dates" }).click();
    const item = page.getByRole("list", { name: "Indexed orders" }).getByRole("listitem");
    await expect(item.getByText(lots, { exact: true })).toBeVisible();
    await expect(item.getByText(reason, { exact: true })).toBeVisible();
    const save = page.getByRole("button", { name: "Export orders for these dates" });
    const [file] = await Promise.all([page.waitForEvent("download"), save.click()]);
    const [head, line] = (await readFile((await file.path())!, "utf8")).trim().split("\r\n");
    expect(head).toContain("Exchange last read (UTC),Index last read (UTC)");
    expect(line).toContain(lots);
    expect(line).toContain(reason);
    expect(line).toContain("Index record");
    expect(await save.evaluate(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    expect(await item.evaluate(el => [el, ...el.querySelectorAll("dd")].every(
      field => field.scrollWidth <= field.clientWidth + 1
    ) && el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
  });
}
