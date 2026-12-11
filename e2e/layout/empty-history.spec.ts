import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import health from "../../src/lib/indexer/fixtures/health.json" with { type: "json" };

for (const [kind, entity, width, zoom] of [
  ["orders", "venueOrders", 320, 200], ["trades", "venueTrades", 1280, 100],
] as const) {
  test(`downloads an empty ${kind} range at ${width}px and ${zoom}% text`, async ({ page }) => {
    const pageInfo = { hasNextPage: false, endCursor: null };
    const endpoint = kind === "orders" ? "**/layout-order-index" : "**/layout-trade-index";
    await page.route(endpoint, async route => {
      const { query } = route.request().postDataJSON();
      const data = query.includes(entity) ? { ...health.data, [entity]: { nodes: [], pageInfo } } : health.data;
      await route.fulfill({ json: { data } });
    });
    await page.setViewportSize({ width, height: 850 });
    await page.goto(`/e2e/layout/index.html?${kind}&text=${zoom}`);
    const save = page.getByRole("button", { name: "Save details for these dates" });
    await expect(save).toHaveCount(0);
    await page.getByRole("button", { name: `Read indexed ${kind} for these dates` }).click();
    await expect(save).toBeVisible();
    expect(await save.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
    const [head, record, ...extra] = (await readFile((await download.path())!, "utf8")).trim().split("\r\n");
    expect(extra).toHaveLength(0);
    expect(head).toContain("Matching records");
    expect(head).not.toMatch(/Trade ID|Order ID/);
    expect(record).toContain(health.data._metadata.genesisHash);
    expect(record).toMatch(/index/i);
  });
}

for (const [kind, source, width, text] of [
  ["orders", "recent", 320, 200], ["trades", "recent", 1280, 100],
  ["deposits", "recent", 320, 200], ["withdrawals", "recent", 1280, 100],
  ["deposits", "index", 320, 200], ["withdrawals", "index", 1280, 100],
] as const) {
  test(`downloads a ${source}-only empty ${kind} read at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(`/e2e/layout/index.html?${kind}&${source}Only&text=${text}`);
    const save = page.getByRole("button", { name: `Save ${source} read details` });
    await expect(save).toBeVisible();
    expect(await save.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    const [file] = await Promise.all([page.waitForEvent("download"), save.click()]);
    const [header, line, ...extra] = (await readFile((await file.path())!, "utf8")).trim().split("\r\n");
    expect(extra).toHaveLength(0);
    const columns = header.split(",");
    const matches = source === "index" ? "Index matches" : "Recent matches";
    expect(columns).toContain(matches);
    expect(line.split(",")[columns.indexOf(matches)]).toBe("0");
    if (source === "index") {
      expect(line.split(",")[columns.indexOf("Last read (UTC)")]).toBe("");
      expect(line.split(",")[columns.indexOf("Last page height gap")]).toBe("2");
    }
    const count = kind === "deposits" || kind === "withdrawals" ? "Matching transfers" : "Matching records";
    expect(columns).toContain(count);
    expect(line.split(",")[columns.indexOf(count)]).toBe("");
    expect(line).toContain("The full count is unknown.");
  });
}
