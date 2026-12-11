import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import health from "../../src/lib/indexer/fixtures/health.json" with { type: "json" };
import orders from "../../src/lib/indexer/fixtures/myOrders.json" with { type: "json" };

import vector from "../../src/venue/fixtures/outcomes-vectors.json" with { type: "json" };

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
  test(`rebuilds a missing wallet order at ${width}px and ${text}% text`, async ({ page }) => {
    const owner = "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403";
    const info = { endCursor: null, hasNextPage: false };
    await page.route("**/layout-order-index", route => route.fulfill({ json: { data: {
      ...health.data, venueOrders: { nodes: [], pageInfo: info },
    } } }));
    const hash = "0x" + "ab".repeat(32);
    await page.route("**/layout-network-record", route => route.fulfill({ json: {
      snapshotId: "47", blockNumber: "300", finalizedHeight: "500", finalizedHash: hash, outcomesRoot: vector.outcomes_root,
      status: "accepted", governance: false, archiveUrl: new URL("/layout-archive", route.request().url()).href,
    } }));
    await page.route("**/layout-archive/snapshots/47/outcomes.scale", route =>
      route.fulfill({ body: Buffer.from(vector.outcomes_scale.slice(2), "hex"), contentType: "application/octet-stream" }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?orders&signed&account=${owner}&text=${text}&date=1700000021000`);
    await page.getByRole("button", { name: "Read indexed orders for these dates" }).click();
    await page.route("**/layout-record-list", route => route.fulfill({ json: { first: "47", last: "40", finalizedHeight: "500",
      finalizedHash: hash, records: [{ snapshotId: "47", blockNumber: "300", finalizedHeight: "500", finalizedHash: hash,
        outcomesRoot: vector.outcomes_root, status: "accepted", governance: false }] } }));
    await page.getByRole("button", { name: "Find network records" }).click();
    const choose = page.getByRole("button", { name: "Read record 47" });
    const group = page.getByRole("group", { name: "Find network records" });
    expect(await group.getByText(hash).evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    await choose.click();
    const row = page.getByRole("list", { name: "Wallet orders in the checked file" }).getByRole("listitem");
    await expect(row.getByText("Missing from the index")).toBeVisible();
    expect(await row.evaluate(el => [el, ...el.querySelectorAll("dd")].every(f => f.scrollWidth <= f.clientWidth + 1 &&
      f.getBoundingClientRect().right <= document.documentElement.clientWidth + 1))).toBe(true);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save wallet orders from this file" }).click()]);
    const [head, record] = (await readFile((await download.path())!, "utf8")).trim().split("\r\n");
    const field = (label: string) => record.split(",")[head.split(",").indexOf(label)];
    expect([field("Coin received"), field("Fee (smallest units)"), field("Gross in the coin's smallest units"), field("Net in the coin's smallest units")])
      .toEqual(["native", "1", "400", "399"]);
    expect([field("Order ID"), field("Order terms record"), field("Wallet for this file"), field("Final network record ID")])
      .toEqual(["21", "47", owner, hash]);
  });
  test(`checks a signed past order and exports its source at ${width}px and ${text}% text`, async ({ page }) => {
    const row = { id: "21", snapshotId: "47", account: "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403",
      tsMs: "1700000021000", market: "native_local:1", side: "buy", type: "limit", price: "250",
      lots: "4", filledLots: "4", outcome: "filled", reason: null, revoked: false };
    const pageInfo = { endCursor: "end", hasNextPage: false };
    await page.route("**/layout-order-index", async route => {
      const { query } = route.request().postDataJSON();
      const data = query.includes("venueOrders") ? { ...health.data, venueOrders: { nodes: [row], pageInfo } }
        : query.includes("venueSnapshots") ? { ...health.data, venueSnapshots: { nodes: [], pageInfo } } : health.data;
      await route.fulfill({ json: { data } });
    });
    const hash = "0x" + "ef".repeat(32);
    let reads = 0;
    await page.route("**/layout-network-record", route => route.fulfill({ json: {
      snapshotId: row.snapshotId, blockNumber: "300", finalizedHeight: reads ? "501" : "500",
      finalizedHash: reads ? hash : "0x" + "ab".repeat(32), outcomesRoot: vector.outcomes_root,
      status: "accepted", governance: false, archiveUrl: new URL("/layout-archive", route.request().url()).href,
    } }));
    await page.route("**/layout-archive/snapshots/47/outcomes.scale", route => {
      reads++;
      return route.fulfill({ body: Buffer.from(vector.outcomes_scale.slice(2), "hex"), contentType: "application/octet-stream" });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?orders&signed&text=${text}&account=${row.account}&date=${row.tsMs}`);
    await page.getByRole("button", { name: "Read indexed orders for these dates" }).click();
    const item = page.getByRole("list", { name: "Indexed orders" }).getByRole("listitem");
    await item.getByRole("button", { name: "Check order file" }).click();
    await expect(item.getByText("This order matches the file.")).toBeVisible();
    await expect(item.getByText(hash)).toBeVisible();
    await expect(item.getByText("399", { exact: true })).toBeVisible();
    expect(await item.evaluate(el => [el, ...el.querySelectorAll("dd,button")].every(node =>
      node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().right <= document.documentElement.clientWidth + 1))).toBe(true);
    for (const label of ["Export indexed orders", "Export orders for these dates"]) {
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: label }).click()]);
      const [head, record] = (await readFile((await download.path())!, "utf8")).trim().split("\r\n");
      const field = (name: string) => record.split(",")[head.split(",").indexOf(name)];
      expect([field("Coin received"), field("Fee (smallest units)"), field("Gross in the coin's smallest units"), field("Net in the coin's smallest units")])
        .toEqual(["native", "1", "400", "399"]);
      expect([field("Network record"), field("Final network record ID"), field("Final network height"), field("Order file root")])
        .toEqual(["This order matches the file.", hash, "501", vector.outcomes_root]);
    }
    expect(reads).toBe(1);
  });

}
for (const { width, text, status } of [
  { width: 320, text: 200, status: "accepted" },
  { width: 1280, text: 100, status: "revoked" },
]) {
  test(`confirms the wallet order before saving split records (${status}, ${width}px)`, async ({ page }) => {
    const owner = "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403";
    const record = (id: string) => vector.records[id === "44" ? 2 : 4];
    const oldHash = "0x" + "ab".repeat(32);
    const recentHash = "0x" + "ef".repeat(32);
    let currentReads = 0;
    let release!: () => void;
    const confirmation = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/layout-network-record*", async route => {
      const url = new URL(route.request().url());
      const id = url.searchParams.get("id")!;
      const rechecking = id === "47" && ++currentReads > 2;
      if (rechecking) await confirmation;
      const recent = id === "44" || rechecking;
      await route.fulfill({ json: { snapshotId: id, blockNumber: id === "44" ? "290" : "300",
        finalizedHeight: recent ? "505" : "500", finalizedHash: recent ? recentHash : oldHash,
        outcomesRoot: record(id).leaf_hash, status: rechecking ? status : "accepted", governance: false,
        archiveUrl: new URL("/layout-archive", url).href } });
    });
    await page.route("**/layout-archive/snapshots/*/outcomes.scale", route => {
      const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
      return route.fulfill({ body: Buffer.from("04" + record(id).scale.slice(2), "hex"), contentType: "application/octet-stream" });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?orders&signed&splitOrder&account=${owner}&text=${text}&date=1700000021000`);
    await page.getByLabel("Network record number").fill("47");
    await page.getByRole("button", { name: "Read orders from this record" }).click();
    const terms = page.getByLabel("Earlier record number");
    await terms.fill("44");
    await page.getByRole("button", { name: "Read earlier order terms" }).click();
    const save = page.getByRole("button", { name: "Save wallet orders from this file" });
    const rows = page.getByRole("list", { name: "Wallet orders in the checked file" });
    try {
      await expect.poll(() => currentReads).toBe(3);
      await expect(save).toHaveCount(0);
      await expect(rows).toHaveCount(0);
    } finally {
      release();
    }
    if (status === "revoked") {
      await expect(page.getByText("Network record withdrawn", { exact: true })).toBeVisible();
      await expect(save).toHaveCount(0);
      await expect(rows).toHaveCount(0);
      return;
    }
    await expect(terms).toHaveValue("44");
    await expect(rows.getByText(recentHash)).toBeVisible();
    expect(await rows.evaluate(el => [el, ...el.querySelectorAll("dd")].every(f =>
      f.scrollWidth <= f.clientWidth + 1 && f.getBoundingClientRect().right <= document.documentElement.clientWidth + 1))).toBe(true);
    const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
    const [header, line] = (await readFile((await download.path())!, "utf8")).trim().split("\r\n");
    const field = (label: string) => line.split(",")[header.split(",").indexOf(label)];
    expect([field("Order ID"), field("Order terms record"), field("Final read ID for the terms"), field("Final network record ID")])
      .toEqual(["21", "44", recentHash, recentHash]);
    await terms.fill("43");
    await expect(rows).toHaveCount(0);
    await expect(save).toHaveCount(0);
  });
}
