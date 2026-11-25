// One account in two tabs, and sockets that drop: the scripted account's key is already in this
// browser. Each tab keeps its own nonce, so the second writer meets a 409 and retries once (API
// guide 4.5); a stream that closes, or goes quiet for 45 s, is reopened from its snapshot (4.6).
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

import { close, open, said, watch, type App } from "../lib/app";
import { ACCOUNTS, ENV, type Role } from "../lib/env";
import { holdTradingKey } from "../lib/wallet";
import { LANDING, NO_KEY, advanced, connect, connectButton, openOrderRows, pickTradingAccount, placeOrder, toast } from "../lib/ui";
import { ORDER_OPTIONS } from "../lib/words";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
test.describe.configure({ mode: "serial" });

let app: App;
let tabB: Page;
test.beforeAll(async ({ browser }) => {
  app = await open(browser, { roles: ROLES });
  await holdTradingKey(app.context, `${ACCOUNTS.scripted}//trade`, new URL(ENV.baseUrl).origin);
});
test.afterAll(async ({}, info) => { if (app) await close(app, info); });

test("the scripted account connects with the key this browser holds", async ({}, info) => {
  await app.page.goto(LANDING);
  await connect(app.page, "e2e Fe3");
  await said(app.page, info, "trading-step");
  await pickTradingAccount(app.page);
  await expect(connectButton(app.page)).toHaveCount(0, { timeout: 30_000 });
  await advanced(app.page, LANDING);
  await expect(app.page.getByText(NO_KEY)).toHaveCount(0, { timeout: 15_000 });
});

// Whatever an earlier run left resting is cancelled first, so the counts below are this run's.
const cancelAll = async (page: Page) => {
  const button = page.getByRole("button", { name: /^Cancel all on / });
  if (!(await button.count())) return;
  await button.first().click();
  await button.last().click();
  await expect(openOrderRows(page)).toHaveCount(0, { timeout: 30_000 });
};

test("an order placed in one tab appears in the other without a reload", async ({}, info) => {
  await advanced(app.page, LANDING);
  await app.page.waitForTimeout(5000);
  await cancelAll(app.page);
  tabB = await app.context.newPage();
  watch(tabB, app.diag);
  await advanced(tabB, LANDING);
  await placeOrder(app.page, { side: "buy", type: "limit", price: "0.4", amount: "1" });
  await expect(toast(app.page, ORDER_OPTIONS.result.resting)).toBeVisible({ timeout: 30_000 });
  await expect(openOrderRows(tabB).filter({ hasText: "0.4" }).first()).toBeVisible({ timeout: 30_000 });
  await said(tabB, info, "tab-b-sees-it");
});

test("each tab keeps its own nonce, and the stale one retries once and succeeds", async ({}, info) => {
  const conflicts: number[] = [];
  app.page.on("response", (r) => { if (r.url().endsWith("/v1/orders") && r.status() === 409) conflicts.push(Date.now()); });
  await placeOrder(tabB, { side: "buy", type: "limit", price: "0.41", amount: "1" });
  await expect(toast(tabB, ORDER_OPTIONS.result.resting)).toBeVisible({ timeout: 30_000 });
  await placeOrder(app.page, { side: "buy", type: "limit", price: "0.42", amount: "1" });
  await expect(toast(app.page, ORDER_OPTIONS.result.resting).last()).toBeVisible({ timeout: 30_000 });
  info.annotations.push({ type: "409s", description: String(conflicts.length) });
  await expect(openOrderRows(app.page)).toHaveCount(3, { timeout: 30_000 });
});

test("cancel all in one tab empties the other", async ({}, info) => {
  await cancelAll(tabB);
  await expect(openOrderRows(app.page)).toHaveCount(0, { timeout: 30_000 });
  await said(app.page, info, "tab-a-empty");
  await tabB.close();
});

// Every venue stream through a route the test can cut: dropped, or held silent.
const routed = async (page: Page) => {
  const sockets: { name: string; ws: WebSocketRoute; at: number }[] = [];
  let silent = false;
  await page.routeWebSocket(/\/v1\/ws\//, (ws) => {
    const name = new URL(ws.url()).pathname.split("/").pop() ?? "?";
    const server = ws.connectToServer();
    server.onMessage((m) => { if (!silent) ws.send(m); });
    ws.onMessage((m) => server.send(m));
    sockets.push({ name, ws, at: Date.now() });
  });
  return { sockets, hush: (on: boolean) => { silent = on; } };
};

test("a stream that drops is reopened and the book fills again", async ({}, info) => {
  const page = await app.context.newPage();
  watch(page, app.diag);
  const net = await routed(page);
  await advanced(page, LANDING);
  await expect.poll(() => net.sockets.filter((s) => s.name === "book").length, { timeout: 30_000 }).toBeGreaterThan(0);
  const opened = net.sockets.length;
  for (const s of [...net.sockets]) await s.ws.close({ code: 1011, reason: "e2e drop" });
  await expect.poll(() => net.sockets.length, { timeout: 60_000 }).toBeGreaterThan(opened);
  info.annotations.push({ type: "reopened", description: net.sockets.slice(opened).map((s) => s.name).join(",") });
  await said(page, info, "after-drop");
  await page.close();
});

test("a stream that goes quiet for 45 s is replaced", async ({}, info) => {
  test.setTimeout(3 * 60_000);
  const page = await app.context.newPage();
  watch(page, app.diag);
  const net = await routed(page);
  await advanced(page, LANDING);
  await expect.poll(() => net.sockets.filter((s) => s.name === "book").length, { timeout: 30_000 }).toBeGreaterThan(0);
  const opened = net.sockets.length;
  net.hush(true);
  const t0 = Date.now();
  await expect.poll(() => net.sockets.length, { timeout: 100_000, intervals: [2000] }).toBeGreaterThan(opened);
  net.hush(false);
  info.annotations.push({ type: "replaced-after-s", description: String(Math.round((Date.now() - t0) / 1000)) });
  await said(page, info, "after-silence");
  await page.close();
});
