import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import health from "../../src/lib/indexer/fixtures/health.json" with { type: "json" };
import trades from "../../src/lib/indexer/fixtures/myTrades.page1.json" with { type: "json" };

for (const [width, text] of [[320, 200], [1280, 100]]) {
  test(`indexed self-trade receipts fit at ${width}px and ${text}% text`, async ({ page }) => {
    const sell = trades.data.venueTrades.nodes[1];
    const gross = "340282366920938463463374607431768211455";
    await page.route("**/layout-trade-index", async route => {
      const { query } = route.request().postDataJSON();
      const data = query.includes("venueTrades") ? { ...health.data, venueTrades: {
        nodes: [{ ...sell, taker: sell.maker, quoteAmount: gross }], pageInfo: { endCursor: "one", hasNextPage: false },
      } } : query.includes("venueSnapshots") ? { ...health.data, venueSnapshots: {
        nodes: [{ id: sell.snapshotId }], pageInfo: { endCursor: "withdrawn", hasNextPage: false },
      } } : health.data;
      await route.fulfill({ json: { data } });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?trades&text=${text}`);
    await page.getByRole("button", { name: "Read indexed trades for these dates" }).click();
    const list = page.getByRole("list", { name: "Indexed trades" });
    await expect(list.getByText((BigInt(gross) - BigInt(sell.makerFee)).toString())).toBeVisible();
    await expect(list.getByText("Network record withdrawn")).toBeVisible();
    await expect(page.getByText("Checked the index for withdrawn records.")).toBeVisible();
    await expect(list.getByText(sell.takerFee)).toBeVisible();
    const save = page.getByRole("button", { name: "Export trades for these dates" });
    const [file] = await Promise.all([page.waitForEvent("download"), save.click()]);
    const lines = (await readFile((await file.path())!, "utf8")).trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("Exchange last read (UTC),Index last read (UTC)");
    for (const line of lines.slice(1)) {
      expect(line).toContain(sell.id);
      expect(line).toContain("Network record withdrawn");
    }
    expect(await save.evaluate(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    expect(await list.evaluate(el => [el, ...el.querySelectorAll("dd")].every(
      field => field.scrollWidth <= field.clientWidth + 1
    ) && el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
  });

  test(`an indexed fill offers its network lookup at ${width}px and ${text}% text`, async ({ page }) => {
    const sell = trades.data.venueTrades.nodes[1];
    await page.route("**/layout-trade-index", async route => {
      const { query } = route.request().postDataJSON();
      const pageInfo = { endCursor: "last", hasNextPage: false };
      const data = query.includes("venueTrades") ? { ...health.data, venueTrades: { nodes: [{ ...sell, revoked: false }], pageInfo } }
        : query.includes("venueSnapshots") ? { ...health.data, venueSnapshots: { nodes: [], pageInfo } } : health.data;
      await route.fulfill({ json: { data } });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?trades&text=${text}`);
    await page.getByRole("button", { name: "Read indexed trades for these dates" }).click();
    const action = page.getByRole("listitem").getByRole("button", { name: "Check network record" });
    await expect(action).toBeEnabled();
    expect(await action.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
  });
}
