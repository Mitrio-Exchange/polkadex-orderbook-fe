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
    const field = page.getByLabel("Order ID");
    await field.fill("023");
    await expect(field).toHaveAccessibleDescription(/leading zero|zero at the start/i, { timeout: 1500 });
    await expect(page.getByRole("button", { name: "Check past order" })).toBeDisabled();
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    expect(await alert.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    await field.press("Home");
    await field.press("Delete");
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("23");
    await expect(alert).toHaveCount(0);
    await field.press("Enter");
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

for (const [width, text] of [[320, 200], [1280, 100]]) {
  test(`checks earlier signed order terms at ${width}px and ${text}% text`, async ({ page }) => {
    const owner = "0x507f203af3d289ede60f603843b3fb0dd86468f96c8f719a268aa79818f4d23d";
    const record = (id: string) => vector.records[id === "44" ? 9 : 11];
    await page.route("**/layout-order-index", route => {
      const { query } = route.request().postDataJSON();
      return route.fulfill({ json: { data: { ...health.data, ...(query.includes("venueOrders") && { venueOrders: {
        nodes: [{ account: owner, market: "native_local:1", id: "23", snapshotId: "47", side: "sell", type: "limit", price: "300",
          lots: "4", filledLots: "1", tsMs: "1700000025000", outcome: "closed", reason: "Expired", revoked: false }],
        pageInfo: { hasNextPage: false, endCursor: "end" } } }) } } });
    });
    await page.route("**/layout-network-record*", route => {
      const url = new URL(route.request().url());
      const id = url.searchParams.get("id") ?? "47";
      return route.fulfill({ json: { snapshotId: id, blockNumber: id === "44" ? "290" : "300",
        finalizedHeight: "500", finalizedHash: "0x" + "ab".repeat(32), status: "accepted", governance: false,
        outcomesRoot: record(id).leaf_hash, archiveUrl: new URL("/layout-archive", url).href } });
    });
    await page.route("**/layout-archive/snapshots/*/outcomes.scale", route => {
      const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
      return route.fulfill({ body: Buffer.from("04" + record(id).scale.slice(2), "hex"), contentType: "application/octet-stream" });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?waitingOutcome&signed&splitOrder&account=${owner}&text=${text}`);
    await page.getByLabel("Order ID").fill("23");
    await page.getByRole("button", { name: "Check past order" }).click();
    await expect(page.getByText("Check an earlier file for the order terms.")).toBeVisible();
    const terms = page.getByLabel("Earlier record number");
    await expect(terms).toBeVisible();
    await terms.fill("44");
    await page.getByRole("button", { name: "Read earlier order terms" }).click();
    const group = page.getByRole("group", { name: "Past order 23" });
    await expect(group.getByText("Expired", { exact: true })).toBeVisible();
    await expect(group.getByText("Lots traded", { exact: true })).toHaveCount(0);
    expect(await group.evaluate(el => [el, ...el.querySelectorAll("input,button,dd")].every(node => node.scrollWidth <= node.clientWidth + 1 &&
      node.getBoundingClientRect().right <= document.documentElement.clientWidth + 1))).toBe(true);
  });
}

test("moves a followed order into a fresh phone browser after the live row is gone", async ({ page, browser }) => {
  const url = "/e2e/layout/index.html?follow&text=200";
  await page.goto(url);
  await page.getByRole("button", { name: "Show waiting trades" }).click();
  await page.getByRole("group", { name: "Trade 23" }).getByRole("button", { name: "Follow order" }).click();
  const section = page.getByText("Order reference file", { exact: true });
  await expect(section).toBeVisible();
  await section.click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save order reference" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("orderbook-order.json");

  const phone = await browser.newPage({ viewport: { width: 320, height: 900 }, hasTouch: true });
  try {
    const target = new URL(page.url());
    target.searchParams.set("gone", "1");
    await phone.goto(target.href);
    await phone.getByRole("button", { name: "Show waiting trades" }).click();
    const order = phone.getByLabel("Order ID");
    await expect(order).toHaveValue("");
    const files = phone.getByText("Order reference file", { exact: true });
    await files.press("Enter");
    const picker = phone.getByLabel("Choose order file");
    await picker.setInputFiles(await file.path());
    const confirm = phone.getByRole("button", { name: "Follow order 23" });
    await expect(confirm).toBeVisible();
    await expect(order).toHaveValue("");
    for (const action of [files, picker, confirm]) {
      expect(await action.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.height >= 44 && rect.width >= 44 && rect.left >= 0 && rect.right <= 321;
      })).toBe(true);
    }
    await confirm.press("Enter");
    await expect(order).toHaveValue("23");
    await expect(phone.getByText("Recorded outcome")).toHaveCount(0);
    await phone.reload();
    await phone.getByRole("button", { name: "Show waiting trades" }).click();
    await expect(order).toHaveValue("23");
    await expect(phone.getByRole("button", { name: "Check past order" })).toBeEnabled();
  } finally { await phone.close(); }
});
