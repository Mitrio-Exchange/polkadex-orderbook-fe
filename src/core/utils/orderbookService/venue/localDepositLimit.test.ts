// @vitest-environment node
import { TypeRegistry } from "@polkadot/types";
import { afterEach, expect, it, vi } from "vitest";
import { localDepositLimit, readLocalDepositLimit } from "./localDepositLimit";

// Fields and enum order from pinned pallet-assets 48.1.0 types.rs. The built-in
// legacy AssetDetails type uses isFrozen, which this runtime no longer uses.
const registry = new TypeRegistry();
registry.register({
  LimitAssetStatus: { _enum: ["Live", "Frozen", "Destroying"] },
  LimitAccountStatus: { _enum: ["Liquid", "Frozen", "Blocked"] },
  LimitReason: { _enum: { Consumer: "Null", Sufficient: "Null", DepositHeld: "u128", DepositRefunded: "Null", DepositFrom: "(AccountId,u128)" } },
  LimitAsset: { owner: "AccountId", issuer: "AccountId", admin: "AccountId", freezer: "AccountId", supply: "u128", deposit: "u128", minBalance: "u128", isSufficient: "bool", accounts: "u32", sufficients: "u32", approvals: "u32", status: "LimitAssetStatus" },
  LimitAccount: { balance: "u128", status: "LimitAccountStatus", reason: "LimitReason", extra: "Null" },
});
const asset = (status = "Live", minBalance = "1000000", supply = "340282366920938463463374607431768211455") =>
  registry.createType("Option<LimitAsset>", { status, minBalance, supply });
const account = (status = "Liquid", balance = "10000001") =>
  registry.createType("Option<LimitAccount>", { status, balance, reason: "Consumer" });
afterEach(() => vi.useRealTimers());

it("reads real Option/Struct/Enum/u128 codecs and leaves the local minimum", () => {
  expect(localDepositLimit(asset(), account())).toEqual({ balance: 10000001n, minimum: 1000000n, max: 9000001n, blocked: null });
});
it("keeps the last unit above Number.MAX_SAFE_INTEGER and caps by supply", () => {
  expect(localDepositLimit(asset("Live", "1"), account("Liquid", "9007199254740993000001")).max).toBe(9007199254740993000000n);
  expect(localDepositLimit(asset("Live", "1", "5"), account()).max).toBe(5n);
});
it.each([["Frozen", "Liquid", "assetFrozen"], ["Destroying", "Liquid", "inactive"], ["Live", "Frozen", "accountFrozen"], ["Live", "Blocked", "accountFrozen"]])(
  "blocks %s assets / %s accounts", (a, b, blocked) => {
    expect(localDepositLimit(asset(a), account(b))).toMatchObject({ max: 0n, blocked });
  });
it("distinguishes an absent account from a minimum-only balance", () => {
  expect(localDepositLimit(asset(), registry.createType("Option<LimitAccount>"))).toMatchObject({ balance: 0n, max: 0n, blocked: "empty" });
  expect(localDepositLimit(asset(), account("Liquid", "1000000"))).toMatchObject({ max: 0n, blocked: "minimum" });
  expect(localDepositLimit(asset(), account("Liquid", "1"))).toMatchObject({ max: 0n, blocked: "minimum" });
});
it("does not convert unreadable or legacy metadata into a movable balance", () => {
  for (const value of [null, {}, registry.createType("Option<LimitAsset>"), { isSome: true, unwrap: () => ({ isFrozen: false }) }]) {
    expect(() => localDepositLimit(value, account())).toThrow();
  }
  expect(() => localDepositLimit(asset(), { isSome: true, unwrap: () => ({ balance: { toBigInt: () => -1n }, status: { toString: () => "Liquid" } }) })).toThrow();
  expect(() => localDepositLimit(asset(), {})).toThrow();
});

const rpc = () => {
  const at = { query: { assets: { asset: vi.fn(async () => asset()), account: vi.fn(async () => account()) } } };
  const api = { rpc: { chain: { getFinalizedHead: vi.fn(async () => "0xfinal") } }, at: vi.fn(async () => at) };
  return { at, api };
};
it("reads both records at the same finalized block using the local id, never the ticker", async () => {
  const { at, api } = rpc();
  expect((await readLocalDepositLimit(api as never, "wallet-a", "local:7")).max).toBe(9000001n);
  expect(api.at).toHaveBeenCalledWith("0xfinal");
  expect(at.query.assets.asset).toHaveBeenCalledWith(7n);
  expect(at.query.assets.account).toHaveBeenCalledWith(7n, "wallet-a");
  for (const id of ["VQ", "local:-1", "local:01", `local:${1n << 128n}`]) {
    await expect(readLocalDepositLimit(api as never, "wallet-a", id)).rejects.toThrow();
  }
  expect(api.at).toHaveBeenCalledTimes(1);
});
it("bounds a stalled read and never continues after a late block reply", async () => {
  vi.useFakeTimers();
  const { api } = rpc();
  let finish!: (value: string) => void;
  api.rpc.chain.getFinalizedHead.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const outcome = readLocalDepositLimit(api as never, "wallet-a", "local:7").catch(e => e);
  await vi.advanceTimersByTimeAsync(10_001);
  expect(await outcome).toBeInstanceOf(Error);
  finish("0xlate"); await Promise.resolve();
  expect(api.at).not.toHaveBeenCalled();
});
it("honors cancellation before and during a read", async () => {
  const { api } = rpc(); const stop = new AbortController(); stop.abort();
  await expect(readLocalDepositLimit(api as never, "wallet-a", "local:7", stop.signal)).rejects.toThrow();
  expect(api.rpc.chain.getFinalizedHead).not.toHaveBeenCalled();
  const next = new AbortController();
  api.rpc.chain.getFinalizedHead.mockImplementation(() => new Promise(() => {}));
  const result = readLocalDepositLimit(api as never, "wallet-a", "local:7", next.signal);
  next.abort(); await expect(result).rejects.toThrow();
  expect(api.at).not.toHaveBeenCalled();
});
