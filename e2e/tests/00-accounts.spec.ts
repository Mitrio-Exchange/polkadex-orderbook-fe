// The accounts before any screen: each test account funded from the development funder, the
// scripted one onboarded as the API guide's section 4.10 describes, and the spare one registered
// with a key this browser never holds (a key "in another browser").
import { expect, test } from "@playwright/test";

import { chain, closeChain, fund, holdings, keyOwner, onboard, pairOf, registered } from "../lib/chain";
import { ACCOUNTS, ENV } from "../lib/env";
import * as venue from "../lib/venue";

const UNIT = 10n ** 12n;
const VQ = 10n ** 6n;
test.afterAll(closeChain);

test("the gateway and the chain answer, and order entry is open", async () => {
  const api = await chain();
  const health = await venue.health();
  expect(health.order_entry_open).toBe(true);
  const book = await venue.book();
  test.info().annotations.push({ type: "book", description: `bids ${book.bids.length}, asks ${book.asks.length}` });
  expect(api.genesisHash.toHex()).toBe(ENV.genesis);
});

test("every test account is funded on chain", async () => {
  const api = await chain();
  for (const uri of Object.values(ACCOUNTS)) {
    const who = pairOf(uri).address;
    await fund(api, who, { native: 1000n * UNIT, quote: 1_000_000n * VQ }, console.log);
    const now = await holdings(api, who);
    expect(now.native).toBeGreaterThanOrEqual(1000n * UNIT - UNIT);
    expect(now.quote).toBeGreaterThanOrEqual(1_000_000n * VQ - 1000n * VQ);
  }
});

test("the scripted account is registered, keyed and holds a trading balance", async () => {
  const api = await chain();
  const main = pairOf(ACCOUNTS.scripted);
  const key = pairOf(`${ACCOUNTS.scripted}//trade`);
  const have = await registered(api, main.address) && (await keyOwner(api, key.address)) !== null
    ? await venue.openSession(key).then((s) => venue.balances(s.token)).catch(() => ({} as venue.Balances)) : {};
  const want = [
    { asset: "quote" as const, id: "local:7", amount: 1000n * VQ },
    { asset: "native" as const, id: "native", amount: 100n * UNIT },
  ].filter((d) => (have[d.id]?.free ?? 0n) + (have[d.id]?.reserved ?? 0n) < d.amount / 2n);
  await onboard(api, main, key.address, want, console.log);
  await expect.poll(async () => (await venue.balances((await venue.openSession(key)).token))["local:7"]?.free ?? 0n,
    { timeout: 180_000, intervals: [3000] }).toBeGreaterThan(0n);
});

test("the spare account is registered with a key held nowhere in the browser", async () => {
  const api = await chain();
  await onboard(api, pairOf(ACCOUNTS.spare), pairOf(`${ACCOUNTS.spare}//elsewhere`).address, [], console.log);
  expect(await keyOwner(api, pairOf(`${ACCOUNTS.spare}//elsewhere`).address)).not.toBeNull();
});
