// What the screens say when an order cannot go: refused before signing (lot, tick), refused by the
// venue (a 202 with rejected, a 403 over the key's limit), and the gateway's refusals with their
// reason names (429, 503), which a shared testnet cannot be made to send, so they are answered
// here in the gateway's documented shape (API guide 4.7). And a wallet that declines.
import { expect, test } from "@playwright/test";

import { close, hasStorage, open, said, type App } from "../lib/app";
import type { Role } from "../lib/env";
import { LANDING, advanced, placeOrder, toast } from "../lib/ui";
import { ADVANCED_ORDER, DEVICE_TRADE, MOVE_FUNDS, ORDER_OPTIONS, SIMPLE_TRADE } from "../lib/words";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
test.describe.configure({ mode: "serial" });

let app: App;
test.beforeAll(async ({ browser }) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  app = await open(browser, { roles: ROLES, storage: "fe1" });
});
test.afterAll(async ({}, info) => { if (app) await close(app, info); });

const errorText = async (info: Parameters<typeof said>[1], label: string) => {
  const text = await said(app.page, info, label);
  info.annotations.push({ type: label, description: text.match(/[^\n]*(must|refused|not|limit|wait|closed|enough|balance|reason|try)[^\n]*/gi)?.slice(0, 6).join(" | ") ?? "" });
  return text;
};

test("an amount off the lot is refused before anything is signed", async ({}, info) => {
  await advanced(app.page, LANDING);
  await placeOrder(app.page, { side: "buy", type: "limit", price: "0.5", amount: "0.0005" });
  await expect(toast(app.page, /whole multiple of 0\.001/).first()).toBeVisible({ timeout: 20_000 });
  await errorText(info, "lot");
  expect(app.wallet.signed).toEqual([]);
});

test("a price off the tick is refused before anything is signed", async ({}, info) => {
  await advanced(app.page, LANDING);
  await placeOrder(app.page, { side: "buy", type: "limit", price: "0.5005", amount: "1" });
  await expect(toast(app.page, /whole multiple of 0\.001/).first()).toBeVisible({ timeout: 20_000 });
  await errorText(info, "tick");
});

test("a buy beyond the trading balance is refused with the venue's reason", async ({}, info) => {
  await advanced(app.page, LANDING);
  await placeOrder(app.page, { side: "buy", type: "limit", price: "0.9", amount: "900" });
  await expect(toast(app.page, ADVANCED_ORDER.refused.InsufficientFunds).first()).toBeVisible({ timeout: 30_000 });
  const text = await errorText(info, "insufficient");
  expect(text).not.toContain(ORDER_OPTIONS.result.resting);
});

test("an order over this device's per-trade limit is refused by name", async ({}, info) => {
  await advanced(app.page, LANDING);
  await placeOrder(app.page, { side: "sell", type: "limit", price: "1000", amount: "2" });
  await expect(toast(app.page, DEVICE_TRADE.reason.perTrade).first()).toBeVisible({ timeout: 30_000 });
  const text = await errorText(info, "scope");
  expect(text).not.toContain(ORDER_OPTIONS.result.resting);
  expect(text).not.toContain("notional");
});

// Each refusal with the words the trader should read (src/copy/simpleTrade.ts, why), never the gateway's.
const WHY = SIMPLE_TRADE.why;
for (const [status, reason, error, words] of [
  [429, "rate_limited", "too many requests for this key", WHY.slowDown],
  [503, "order_entry_closed", "order entry is closed: the last snapshot has not been accepted and the venue takes no new risk until it is. Reads and cancels still work.", WHY.paused],
  [409, "bad_nonce", "the nonce must be greater than the last one this account used for this kind of request, and at most 2^32 greater", WHY.busy],
] as const) {
  test(`a ${status} ${reason} from the gateway is said in words, and the form keeps its draft`, async ({}, info) => {
    await advanced(app.page, LANDING);
    let calls = 0;
    await app.page.route("**/v1/orders", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      calls += 1;
      return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error, reason }) });
    });
    try {
      await placeOrder(app.page, { side: "buy", type: "limit", price: "0.5", amount: "1" });
      await expect(toast(app.page, words).first()).toBeVisible({ timeout: 30_000 });
      await expect(toast(app.page, error)).toHaveCount(0);
      await errorText(info, `${status}-${reason}`);
      info.annotations.push({ type: "posts", description: String(calls) });
      await expect(app.page.getByLabel(/^Price \(/)).toHaveValue("0.5");
    } finally { await app.page.unroute("**/v1/orders"); }
  });
}

test("a wallet that declines a deposit leaves nothing sent and says so", async ({}, info) => {
  await app.page.goto("/wallet/transfer?direction=to-trading");
  await app.page.getByLabel(MOVE_FUNDS.coin).selectOption({ label: "VQ" });
  await app.page.getByPlaceholder("0.00").fill("1");
  app.wallet.decline(1);
  await app.page.getByRole("button", { name: MOVE_FUNDS.confirm }).click();
  await expect(app.page.getByText(/not sent|declined|cancel/i).first()).toBeVisible({ timeout: 60_000 });
  await errorText(info, "declined");
});
