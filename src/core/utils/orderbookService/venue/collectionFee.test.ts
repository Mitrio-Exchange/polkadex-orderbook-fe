import { expect, it, vi } from "vitest";
import { prepareCollection, assertCollectionReview } from "./collectionFee";

const main = "0x" + "11".repeat(32);
const genesis = "0x" + "22".repeat(32);
const config = { genesisHash: genesis, venueId: 2, pallet: "VenueSettlement", nativeSymbol: "UNIT", nativeDecimals: 12 };
const leaves = [{ index: 3, asset: "local:7", units: "1001" }, { index: 8, asset: "native", units: "6" }];
const target = { main, sid: 19, leaves };
function fixture() {
  const api = { genesisHash: { toHex: () => genesis }, runtimeVersion: { specVersion: 12, transactionVersion: 2 },
    consts: { venueSettlement: { venueId: 2 }, balances: { existentialDeposit: 30n } },
    rpc: { system: { properties: vi.fn(async () => ({ tokenSymbol: { isSome: true, unwrap: () => ["UNIT"] },
      tokenDecimals: { isSome: true, unwrap: () => [12] } })) } },
    query: { system: { account: vi.fn(async () => ({ data: { free: 9007199254741093n, reserved: 0n, frozen: 60n } })) } } };
  const price = vi.fn(async (_main: string, _options: unknown) => ({ partialFee: "9007199254740993" }));
  const claim = vi.fn(async ({ index }: { index: number }) => ({
    method: { toHex: () => "0x0" + index }, paymentInfo: index === 3 ? price : async () => ({ partialFee: "6" }),
  }));
  const withdrawals = vi.fn(async () => leaves.map(leaf => ({ snapshot_id: 19, index: leaf.index, asset: { id: leaf.asset, decimal: 3 },
    amountText: leaf.index === 3 ? "1.001" : "0.006", status: "READY: slow lane" })));
  return { api, price, claim, withdrawals, read: () => prepareCollection(config, Promise.resolve(api as never), { claim, withdrawals } as never, target) };
}
it("prices each reviewed leaf and totals exact units using the paying wallet's spendable funds", async () => {
  const f = fixture(); const { review, calls } = await f.read();
  expect(review).toMatchObject({ main, snapshotId: 19, indexes: [3, 8], fee: "9007199254740999",
    available: "9007199254741033", fees: ["9007199254740993", "6"], methods: ["0x03", "0x08"], symbol: "UNIT", decimals: 12 });
  expect(calls).toHaveLength(2);
  expect(f.price).toHaveBeenCalledWith(main, { tip: 0 });
  expect(f.claim.mock.calls.map(([leaf]) => leaf)).toEqual(leaves.map(leaf => ({ snapshotId: 19, ...leaf })));
});
it("retains the wallet minimum even when the frozen balance is smaller", async () => {
  const f = fixture(); f.api.query.system.account.mockResolvedValue({ data: { free: 100n, frozen: 1n, reserved: 5n } });
  expect((await f.read()).review.available).toBe("75");
});
it.each(["network", "venue", "fee units", "coin", "amount", "held", "duplicate", "different index", "runtime", "unknown balance", "partial fee"])(
  "fails the quote when a required fact changes (%s)", async kind => {
    const f = fixture();
    if (kind === "network") f.api.genesisHash.toHex = () => "0x" + "33".repeat(32);
    if (kind === "venue") f.api.consts.venueSettlement.venueId++;
    if (kind === "fee units") f.api.rpc.system.properties.mockResolvedValue({ tokenSymbol: { isSome: true, unwrap: () => ["OTHER"] }, tokenDecimals: { isSome: true, unwrap: () => [12] } });
    if (["coin", "amount", "held", "duplicate", "different index"].includes(kind)) {
      const rows = await f.withdrawals();
      if (kind === "coin") rows[0].asset.id = "local:9";
      if (kind === "amount") rows[0].amountText = "2";
      if (kind === "held") rows[0].status = "WAITING";
      if (kind === "duplicate") rows.push(rows[0]);
      if (kind === "different index") rows[0].index = 12;
      f.withdrawals.mockResolvedValue(rows);
    }
    if (kind === "runtime") f.price.mockImplementation(async () => { f.api.runtimeVersion.specVersion++; return { partialFee: "1" }; });
    if (kind === "unknown balance") f.api.query.system.account.mockRejectedValue(Error("unavailable"));
    if (kind === "partial fee") f.price.mockResolvedValue({ partialFee: "1.1" });
    await expect(f.read()).rejects.toThrow();
  });
it("requires fresh calls, sufficient funds and fees within the reviewed charge for each remaining leaf", async () => {
  const { review } = await fixture().read();
  const now = review.quotedAt;
  expect(() => assertCollectionReview(review, review, now)).not.toThrow();
  for (const change of [{ main: "0x" + "44".repeat(32) }, { fee: "9007199254741000" }, { fees: ["9007199254740992", "7"] },
    { available: "9007199254740998" }, { methods: ["0x03", "0x99"] }, { snapshotId: 20 }, { specVersion: "99" }, { transactionVersion: "3" },
    { genesisHash: "other" }, { venueId: 3 }, { symbol: "OTHER" }, { decimals: 10 }, { indexes: [3, 9] }]) {
    expect(() => assertCollectionReview(review, { ...review, ...change }, now), JSON.stringify(change)).toThrow();
  }
  expect(() => assertCollectionReview(review, review, now + 60_000)).toThrow();
  expect(() => assertCollectionReview(review, review, now - 1)).toThrow();
});
