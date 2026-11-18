// Connect a wallet and set up this device: paying from the wallet (two extrinsics) and through the
// sponsor (one wrapped authorisation), a key registered elsewhere, and a reload that keeps the key.
import { expect, test } from "@playwright/test";

import { close, hasStorage, open, said, saveStorage } from "../lib/app";
import { chain, pairOf, registered } from "../lib/chain";
import { ACCOUNTS, ENV, type Role } from "../lib/env";
import { LANDING, NO_KEY, connect, pro, setUpDevice } from "../lib/ui";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
const proxies = async (uri: string) => {
  const api = await chain();
  const record = (await (api.query as never as Record<string, Record<string, (a: string) => Promise<{ toJSON(): unknown }>>>)
    .venueSettlement.accounts(pairOf(uri).address)).toJSON() as { proxies: string[] } | null;
  return record?.proxies ?? [];
};

test.describe.configure({ mode: "serial" });

test("the connect flow lists the wallet's accounts and names a key held in another browser", async ({ browser }, info) => {
  const app = await open(browser, { roles: ROLES });
  try {
    await app.page.goto(LANDING);
    await connect(app.page, "e2e Fe4");
    const text = await said(app.page, info, "trading-step-elsewhere");
    expect(text).toMatch(/another browser|other browser|elsewhere|this browser/i);
    await expect(app.page.locator("button:disabled", { hasText: "Trading account" }).first()).toBeVisible();
  } finally { await close(app, info); }
});

for (const [role, payer, label] of [["direct", "direct", "fe1"], ["sponsored", "sponsored", "fe2"]] as const) {
  test(`a new account sets up this device, ${payer === "direct" ? "paying from its wallet" : "through the sponsor"}`, async ({ browser }, info) => {
    test.setTimeout(8 * 60_000);
    const done = hasStorage(label) && (await proxies(ACCOUNTS[role])).length > 0;
    test.skip(done, `${ACCOUNTS[role]} was set up by an earlier run; its stored key is used`);
    const app = await open(browser, { roles: ROLES });
    try {
      await app.page.goto(LANDING);
      await connect(app.page, `e2e ${ACCOUNTS[role].slice(2)}`);
      await setUpDevice(app.page, payer);
      await said(app.page, info, "after-confirm");
      await expect(app.page.getByText("Device access is set up")).toBeVisible({ timeout: 5 * 60_000 });
      await said(app.page, info, "done");
      expect(await registered(await chain(), pairOf(ACCOUNTS[role]).address)).toBe(true);
      expect((await proxies(ACCOUNTS[role])).length).toBeGreaterThan(0);
      const kinds = app.wallet.signed.map((s) => s.kind);
      info.annotations.push({ type: "wallet", description: kinds.join(",") });
      expect(kinds).toEqual(payer === "direct" ? ["payload", "payload"] : ["raw"]);
      await app.page.getByRole("button", { name: "Start trading" }).click();
      await saveStorage(app, label);
    } finally { await close(app, info); }
  });
}

test("a reload keeps the account connected with its key, and no wallet prompt", async ({ browser }, info) => {
  test.skip(!hasStorage("fe1"), "no stored key from the setup test");
  const app = await open(browser, { roles: ROLES, storage: "fe1" });
  try {
    await app.page.goto(LANDING);
    await app.page.reload();
    await expect(app.page.getByRole("button", { name: "Connect Wallet", exact: true })).toHaveCount(0, { timeout: 30_000 });
    await pro(app.page, LANDING);
    await expect(app.page.getByText(NO_KEY)).toHaveCount(0, { timeout: 15_000 });
    await said(app.page, info, "reloaded");
    expect(app.wallet.signed).toEqual([]);
  } finally { await close(app, info); }
});

// Every extrinsic the page submits to the node, from the JSON-RPC it sends on the node's socket.
const countSubmissions = async (app: Awaited<ReturnType<typeof open>>) => {
  const sent: string[] = [];
  await app.page.routeWebSocket(new RegExp(new URL(ENV.rpc).host.replace(/\./g, "\\.")), (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => {
      try {
        const call = JSON.parse(String(m)) as { method?: string; params?: unknown[] };
        if (call.method?.startsWith("author_submit")) sent.push(String(call.params?.[0]));
      } catch { /* Not JSON-RPC. */ }
      server.send(m);
    });
  });
  return sent;
};

test("a device setup sends each signed extrinsic to the node once", async ({ browser }, info) => {
  test.setTimeout(8 * 60_000);
  test.skip((await proxies(ACCOUNTS.fresh)).length > 0, `${ACCOUNTS.fresh} was set up by an earlier run`);
  const app = await open(browser, { roles: [...ROLES, "fresh"] });
  try {
    const sent = await countSubmissions(app);
    await app.page.goto(LANDING);
    await connect(app.page, `e2e ${ACCOUNTS.fresh.slice(2)}`);
    await setUpDevice(app.page, "direct");
    await expect(app.page.getByText("Device access is set up")).toBeVisible({ timeout: 5 * 60_000 });
    await said(app.page, info, "done");
    info.annotations.push({ type: "submissions", description: String(sent.length) });
    // register and add_proxy: two signatures, two submissions, no copy sent again.
    expect(app.wallet.signed.map((s) => s.kind)).toEqual(["payload", "payload"]);
    expect(sent).toHaveLength(2);
    expect(new Set(sent).size).toBe(2);
  } finally { await close(app, info); }
});

