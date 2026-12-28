// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeAddress, decodeAddress } from "@polkadot/util-crypto";
import { sendDeposit } from "./depositSubmission";

const main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const hash = `0x${"ab".repeat(32)}`; const blockHash = `0x${"cd".repeat(32)}`;
const text = (v: string) => ({ toString: () => v });
const event = (section: string, method: string, data: unknown[] = [], index = 2) => ({
  phase: { isApplyExtrinsic: true, asApplyExtrinsic: text(String(index)) }, event: { section, method, data },
});
const deposited = () => event("venueSettlement", "Deposited", [text(encodeAddress(decodeAddress(main), 88)),
  { type: "Local", value: text("7") }, text("2500000"), text("41")]);
const final = () => ({ status: { isFinalized: true, asFinalized: { toHex: () => blockHash } }, txIndex: 2, txHash: { toHex: () => hash },
  events: [deposited(), event("system", "ExtrinsicSuccess")] });
const target = { main, assetId: "local:7", units: "2500000", pallet: "VenueSettlement" };
function signed(reply: unknown) {
  const stop = vi.fn();
  const tx = { hash: { toHex: () => hash }, send: vi.fn(async (cb: (v: unknown) => void) => { cb(reply); return stop; }) };
  return { tx, stop };
}
afterEach(() => vi.useRealTimers());
describe("one deposit's finalized receipt", () => {
  it("matches wallet bytes, asset, units and the exact extrinsic's events", async () => {
    const { tx, stop } = signed(final());
    expect(await sendDeposit(tx as never, target)).toEqual({ state: "finalized", hash, blockHash, ingressNonce: "41" });
    await Promise.resolve(); expect(stop).toHaveBeenCalledOnce(); expect(tx.send).toHaveBeenCalledOnce();
  });
  it.each(["wallet", "asset", "amount", "pallet", "phase", "duplicate", "missing-success", "nonce"])("cannot confirm mismatched %s", async kind => {
    const r = final(); const d = r.events[0];
    if (kind === "wallet") d.event.data[0] = text("wrong");
    if (kind === "asset") d.event.data[1] = { type: "Local", value: text("8") };
    if (kind === "amount") d.event.data[2] = text("1");
    if (kind === "nonce") d.event.data[3] = text("18446744073709551616");
    if (kind === "pallet") d.event.section = "anotherVenue";
    if (kind === "phase") d.phase.asApplyExtrinsic = text("3");
    if (kind === "duplicate") r.events.push(deposited());
    if (kind === "missing-success") r.events.pop();
    expect(await sendDeposit(signed(r).tx as never, target)).toEqual({ state: "unknown", hash });
  });
  it("reports finalized refusal, without treating it as an added balance", async () => {
    const r = final(); r.events = [event("system", "ExtrinsicFailed")];
    expect(await sendDeposit(signed(r).tx as never, target)).toEqual({ state: "failed", hash });
  });
  it.each([
    ["HaltedError", "halted"], ["CapExceeded", "full"], ["TooManyPendingDeposits", "waiting"],
    ["AssetNotEnabled", "closed"], ["ZeroAmount", undefined],
  ])("names the refusal %s when the network does", async (name, why) => {
    const r = { ...final(), dispatchError: { isModule: true, asModule: {} } }; r.events = [event("system", "ExtrinsicFailed")];
    const { tx } = signed(r);
    const findMetaError = vi.fn(() => ({ section: "venueSettlement", name }));
    expect(await sendDeposit({ ...tx, registry: { findMetaError } } as never, target)).toEqual({ state: "failed", hash, ...(why ? { why } : {}) });
  });
  it.each([
    ["another pallet's error", () => ({ section: "balances", name: "HaltedError" })],
    ["an unreadable error", () => { throw Error("metadata"); }],
  ])("keeps a plain refusal for %s", async (_name, findMetaError) => {
    const r = { ...final(), dispatchError: { isModule: true, asModule: {} } }; r.events = [event("system", "ExtrinsicFailed")];
    const { tx } = signed(r);
    expect(await sendDeposit({ ...tx, registry: { findMetaError } } as never, target)).toEqual({ state: "failed", hash });
  });
  it("times out an in-block result as unknown and cleans up its subscription", async () => {
    vi.useFakeTimers(); const r = final(); r.status.isFinalized = false;
    const { tx, stop } = signed(r); const pending = sendDeposit(tx as never, target);
    await vi.advanceTimersByTimeAsync(45_001);
    expect(await pending).toEqual({ state: "unknown", hash }); expect(stop).toHaveBeenCalledOnce();
  });
  it("a send rejection is uncertain, not proof that the transfer failed", async () => {
    const { tx } = signed(final()); tx.send.mockRejectedValueOnce(Error("socket lost"));
    expect(await sendDeposit(tx as never, target)).toEqual({ state: "unknown", hash });
  });
});
