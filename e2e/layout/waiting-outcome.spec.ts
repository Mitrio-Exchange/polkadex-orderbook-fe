import { expect, test } from "@playwright/test";
import health from "../../src/lib/indexer/fixtures/health.json" with { type: "json" };
import vector from "../../src/venue/fixtures/outcomes-vectors.json" with { type: "json" };

for (const [width, text] of [[320, 200], [1280, 100]]) {
  test(`checks a waiting order outcome from a signed file at ${width}px and ${text}% text`, async ({ page }) => {
    const owner = "0x507f203af3d289ede60f603843b3fb0dd86468f96c8f719a268aa79818f4d23d";
    const hash = "0x" + "ab".repeat(32);
    await page.route("**/layout-order-index", route => {
      const { query } = route.request().postDataJSON();
      return route.fulfill({ json: { data: { ...health.data, ...(query.includes("venueOrders") && { venueOrders: {
        nodes: [{ account: owner, market: "native_local:1", id: "23", snapshotId: "47", side: "sell", type: "limit", price: "300",
          lots: "4", filledLots: "0", tsMs: "1700000025000", outcome: "closed", reason: "Expired", revoked: false }],
        pageInfo: { hasNextPage: false, endCursor: "end" } } }) } } });
    });
    await page.route("**/layout-network-record", route => route.fulfill({ json: { snapshotId: "47", blockNumber: "300",
      finalizedHeight: "500", finalizedHash: hash, status: "accepted", governance: false, outcomesRoot: vector.outcomes_root,
      archiveUrl: new URL("/layout-archive", route.request().url()).href } }));
    await page.route("**/layout-archive/snapshots/47/outcomes.scale", route =>
      route.fulfill({ body: Buffer.from(vector.outcomes_scale.slice(2), "hex"), contentType: "application/octet-stream" }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?waitingOutcome&signed&account=${owner}&text=${text}`);
    await page.getByLabel("Order ID").fill("23");
    await page.getByRole("button", { name: "Check past order" }).click();
    const group = page.getByRole("group", { name: "Past order 23" });
    await expect(group.getByText("This order matches the file.")).toBeVisible();
    await expect(group.getByText("Expired")).toBeVisible();
    await expect(group.getByText(hash)).toBeVisible();
    expect(await group.evaluate(el => [el, ...el.querySelectorAll("dd")].every(node => node.scrollWidth <= node.clientWidth + 1 &&
      node.getBoundingClientRect().right <= document.documentElement.clientWidth + 1))).toBe(true);
  });
}

for (const [width, text] of [[320, 200], [1280, 100]]) {
  test(`follows and forgets an order across a browser reload at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const url = `/e2e/layout/index.html?follow&text=${text}`;
    await page.goto(url);
    const open = () => page.getByRole("button", { name: "Show waiting trades" }).click();
    await open();
    await page.getByRole("group", { name: "Trade 23" }).getByRole("button", { name: "Follow order" }).click();
    await page.reload(); await open();
    await expect(page.getByText("Followed order 23")).toBeVisible();
    await page.goto(url + "&gone"); await open();
    await expect(page.getByRole("group", { name: "Trade 23" })).toHaveCount(0);
    const forget = page.getByRole("button", { name: "Forget order" });
    expect(await forget.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    await forget.click();
    await page.reload(); await open();
    await expect(page.getByText("Followed order 23")).toHaveCount(0);
  });
}
