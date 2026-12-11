import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import vector from "../../src/venue/fixtures/outcomes-vectors.json" with { type: "json" };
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
  test(`checks a signed trade and downloads its finalized evidence at ${width}px and ${text}% text`, async ({ page }) => {
    const fill = { id: "21:20:21", seq: "21", fill: 0, snapshotId: "47", blockNumber: "300", tsMs: "1700000021000",
      market: "native_local:1", price: "250", lots: "4", quoteAmount: "1000", makerOrder: "20", takerOrder: "21",
      makerSide: "sell", makerFee: "1", takerFee: "1", maker: "0x507f203af3d289ede60f603843b3fb0dd86468f96c8f719a268aa79818f4d23d",
      taker: "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403", revoked: false };
    const other = { ...fill, id: "22:20:22", seq: "22", takerOrder: "22" };
    let fileReads = 0;
    await page.route("**/layout-trade-index", async route => {
      const { query } = route.request().postDataJSON();
      const pageInfo = { endCursor: "last", hasNextPage: false };
      const data = query.includes("venueTrades") ? { ...health.data, venueTrades: { nodes: [fill, other], pageInfo } }
        : query.includes("venueSnapshots") ? { ...health.data, venueSnapshots: { nodes: [], pageInfo } } : health.data;
      await route.fulfill({ json: { data } });
    });
    const finalizedHash = "0x" + "cd".repeat(32);
    await page.route("**/layout-network-record", route => route.fulfill({ json: {
      snapshotId: "47", blockNumber: "300", finalizedHeight: fileReads ? "501" : "500", finalizedHash: fileReads ? finalizedHash : "0x" + "ab".repeat(32),
      outcomesRoot: vector.outcomes_root, status: "accepted", governance: false, archiveUrl: new URL("/layout-archive", route.request().url()).href,
    } }));
    await page.route("**/layout-archive/snapshots/47/outcomes.scale", route => {
      fileReads++;
      return route.fulfill({ body: Buffer.from(vector.outcomes_scale.slice(2), "hex"), contentType: "application/octet-stream" });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?trades&signed&text=${text}&account=${fill.taker}&date=${fill.tsMs}`);
    await page.getByRole("button", { name: "Read indexed trades for these dates" }).click();
    const index = page.getByRole("list", { name: "Indexed trades" });
    const receipt = index.getByRole("listitem").filter({ hasText: fill.id });
    await receipt.getByRole("button", { name: "Check network record" }).click();
    const checkFile = receipt.getByRole("button", { name: "Check trade file" });
    await checkFile.click();
    await expect(receipt.getByText("Trade matches the network file")).toBeVisible();
    const buy = receipt.getByRole("group", { name: "Order that matched it" });
    await expect(buy.getByText("400", { exact: true })).toBeVisible();
    await expect(buy.getByText("399", { exact: true })).toBeVisible();
    await expect(buy.getByText("The buy totals come from the checked trade file.")).toBeVisible();
    await expect(receipt.getByText("501")).toBeVisible();
    const mismatch = page.getByRole("listitem").filter({ hasText: other.id });
    await expect(mismatch.getByText("This trade does not match the network file.")).toBeVisible();
    await expect(mismatch.getByText("501")).toBeVisible();
    expect(fileReads).toBe(1);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export trades for these dates" }).click()]);
    const csv = await readFile((await download.path())!, "utf8");
    const rows = csv.split("\r\n");
    const otherRow = rows.find(line => line.includes(other.id));
    expect(otherRow).toContain("This trade does not match the network file.");
    expect(otherRow).toContain(`501,${finalizedHash}`);
    expect(csv).toContain("Trade matches the network file");
    expect(csv).toContain(`501,${finalizedHash}`);
    expect(csv).toContain("native,1,400,399,");
    expect(csv).toContain("The buy totals come from the checked trade file.");
    expect(await receipt.evaluate(el => [el, ...el.querySelectorAll("dd,button")].every(node =>
      node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().right <= document.documentElement.clientWidth + 1))).toBe(true);

    await page.reload();
    await page.getByLabel("Network record number").fill("47");
    await page.getByRole("button", { name: "Read trades from this record" }).click();
    const rebuilt = page.getByRole("list", { name: "Wallet trades in the checked file" });
    await expect(rebuilt.getByText("No index result to check")).toBeVisible();
    await expect(rebuilt.getByText(fill.taker, { exact: true })).toBeVisible();
    await expect(rebuilt.getByRole("listitem")).toHaveCount(1);
    const exportFile = page.getByRole("button", { name: "Export wallet trades from the checked file" });
    const [walletFile] = await Promise.all([page.waitForEvent("download"), exportFile.click()]);
    const [head, row] = (await readFile((await walletFile.path())!, "utf8")).trim().split("\r\n");
    const column = (label: string) => row.split(",")[head.split(",").indexOf(label)];
    expect(column("Network genesis hash")).toBe(health.data._metadata.genesisHash);
    expect(column("Wallet for this file")).toBe(fill.taker);
    expect(column("Base sum in the coin's smallest units")).toBe("400");
    expect(column("Final network record ID")).toBe(finalizedHash);
    expect(fileReads).toBe(2);
    for (const element of [rebuilt, exportFile, page.getByRole("button", { name: "Read trades from this record" })]) {
      expect(await element.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
        el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    }
  });

}
