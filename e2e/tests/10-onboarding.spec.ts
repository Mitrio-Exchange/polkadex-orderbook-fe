// Connect a wallet and set up this device: paying from the wallet (add_proxy, after register for an
// account the chain does not know yet) and through the sponsor (one wrapped authorisation), a key
// registered elsewhere, and a reload that keeps the key.
import { expect, test } from "@playwright/test";

import { close, hasStorage, open, said, saveStorage } from "../lib/app";
import { chain, pairOf, registered } from "../lib/chain";
import { ACCOUNTS, ENV, type Role } from "../lib/env";
import { LANDING, NO_KEY, advanced, connect, connectButton, setUpDevice } from "../lib/ui";
import { DEVICE_SETUP, SETUP_REVIEW } from "../lib/words";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
const proxies = async (uri: string) => {
  const api = await chain();
  const record = (await (api.query as never as Record<string, Record<string, (a: string) => Promise<{ toJSON(): unknown }>>>)
    .venueSettlement.accounts(pairOf(uri).address)).toJSON() as { proxies: string[] } | null;
  return record?.proxies ?? [];
};

// What a setup paid from the wallet signs, for the account as the chain holds it before the setup
// (the app's rule in deviceRegistration.ts): add_proxy alone once the account is registered, else
// register and add_proxy, as one batched call where the runtime has utility.batchAll.
const directSignatures = async (uri: string) => {
  const api = await chain();
  if (await registered(api, pairOf(uri).address)) return ["payload"];
  return typeof api.tx.utility?.batchAll === "function" ? ["payload"] : ["payload", "payload"];
};

test.describe.configure({ mode: "serial" });

test("the connect flow lists the wallet's accounts and names a key held in another browser", async ({ browser }, info) => {
  const app = await open(browser, { roles: ROLES });
  try {
    await app.page.goto(LANDING);
    await connect(app.page, "e2e Fe4");
    const text = await said(app.page, info, "trading-step-elsewhere");
    expect(text).toMatch(/another browser|other browser|elsewhere|this browser/i);
    await expect(app.page.locator("button:disabled", { hasText: SETUP_REVIEW.deviceKey }).first()).toBeVisible();
  } finally { await close(app, info); }
});

for (const [role, payer, label] of [["direct", "direct", "fe1"], ["sponsored", "sponsored", "fe2"]] as const) {
  test(`an account sets up this device, ${payer === "direct" ? "paying from its wallet" : "through the sponsor"}`, async ({ browser }, info) => {
    test.setTimeout(8 * 60_000);
    const done = hasStorage(label) && (await proxies(ACCOUNTS[role])).length > 0;
    test.skip(done, `${ACCOUNTS[role]} was set up by an earlier run; its stored key is used`);
    // The sponsor's one authorisation adds the key, registered account or not (pallet ruling 77).
    const want = payer === "direct" ? await directSignatures(ACCOUNTS[role]) : ["raw"];
    const app = await open(browser, { roles: ROLES });
    try {
      await app.page.goto(LANDING);
      await connect(app.page, `e2e ${ACCOUNTS[role].slice(2)}`);
      await setUpDevice(app.page, payer);
      await said(app.page, info, "after-confirm");
      await expect(app.page.getByText(DEVICE_SETUP.done)).toBeVisible({ timeout: 5 * 60_000 });
      await said(app.page, info, "done");
      expect(await registered(await chain(), pairOf(ACCOUNTS[role]).address)).toBe(true);
      expect((await proxies(ACCOUNTS[role])).length).toBeGreaterThan(0);
      const kinds = app.wallet.signed.map((s) => s.kind);
      info.annotations.push({ type: "wallet", description: `${kinds.join(",")}, expected ${want.join(",")}` });
      expect(kinds).toEqual(want);
      await app.page.getByRole("button", { name: SETUP_REVIEW.startTrading }).click();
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
    await expect(connectButton(app.page)).toHaveCount(0, { timeout: 30_000 });
    await advanced(app.page, LANDING);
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
  const want = await directSignatures(ACCOUNTS.fresh);
  const app = await open(browser, { roles: [...ROLES, "fresh"] });
  try {
    const sent = await countSubmissions(app);
    await app.page.goto(LANDING);
    await connect(app.page, `e2e ${ACCOUNTS.fresh.slice(2)}`);
    await setUpDevice(app.page, "direct");
    await expect(app.page.getByText(DEVICE_SETUP.done)).toBeVisible({ timeout: 5 * 60_000 });
    await said(app.page, info, "done");
    info.annotations.push({ type: "submissions", description: String(sent.length) });
    // One submission for each signature, and no copy sent again.
    expect(app.wallet.signed.map((s) => s.kind)).toEqual(want);
    expect(sent).toHaveLength(want.length);
    expect(new Set(sent).size).toBe(want.length);
  } finally { await close(app, info); }
});
