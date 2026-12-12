// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { VenueError } from "@/venue/errors";
import { describeRemovalFileError, describeRemovalCheckError, createDeviceRemoval, withRemovalLock, describeRemovalRequestError } from "./deviceRemoval";
import type { RemovalFeeQuote } from "./removalFee";
import type { RemovalHistory } from "./removalHistory";
import { encodeRemovalRecovery } from "./removalRecoveryFile";

const main = `0x${"11".repeat(32)}`, proxy = `0x${"22".repeat(32)}`;
const config = { genesisHash: `0x${"aa".repeat(32)}`, venueId: 0, pallet: "VenueSettlement" };
const hash = `0x${"bb".repeat(32)}`;
const history = (nextBlock = "1184"): RemovalHistory => ({ floorBlock: "1000", headBlock: "1200", headHash: hash, nextBlock, nextHash: config.genesisHash });
const wallet = { address: main, signer: {} };
// The controller forwards this public review; the service verifies its fee and binding.
const review: RemovalFeeQuote = { main, proxy, ...config, fee: "1", symbol: "UNIT", decimals: 12,
  callHex: "0x0102", specVersion: "1", transactionVersion: "1", tokenSource: "settings", quotedAt: Date.now() };
afterEach(() => vi.unstubAllGlobals());
const fixture = () => {
  const entries = new Map<string, string>();
  const storage = { getItem: vi.fn((k: string) => entries.get(k) ?? null), setItem: vi.fn((k: string, v: string) => { entries.set(k, v); }), removeItem: vi.fn((k: string) => { entries.delete(k); }) };
  const read = vi.fn().mockResolvedValue({ linked: true, block: "1000" });
  const send = vi.fn().mockResolvedValue("unknown");
  const prepare = vi.fn().mockResolvedValue({ hash, send });
  const lock = vi.fn(async (_key, run) => run());
  const options = { main, config, storage: storage as never, read, prepare, lock };
  return { entries, storage, read, send, prepare, options, removal: createDeviceRemoval(options) };
};
describe("durable device removal", () => {
  it("keeps file errors in their original stage", async () => {
    const f = fixture();
    await f.removal.start(proxy, wallet as never, review);
    const conflict = await f.removal.restore(f.removal.exportFile(hash)).catch(error => error);
    expect(describeRemovalFileError(conflict, "store")).toBe(T.fileConflict);
    expect(describeRemovalFileError(conflict, "read")).toBe(T.fileReadFailed);
    expect(describeRemovalFileError(new VenueError({ kind: "invalid", message: T.fileTooLarge }), "store")).toBe(T.fileStoreFailed);
    expect(describeRemovalFileError(new VenueError({ kind: "invalid", reason: "other", message: T.fileWallet }), "read")).toBe(T.fileReadFailed);
  });

  it("limits timeouts to a chosen node and its own timeout signal", () => {
    const timeout = new VenueError({ kind: "network", message: T.nodeTimeout });
    expect(describeRemovalCheckError(timeout, false)).toBe(T.checkFailed);
    expect(describeRemovalCheckError(timeout, true)).toBe(T.nodeTimeout);
    expect(describeRemovalCheckError(new VenueError({ kind: "network", reason: "other", message: T.nodeTimeout }), true)).toBe(T.nodeFailed);
  });

  it("recognizes a local preparation refusal without trusting lookalike errors", async () => {
    const f = fixture();
    f.prepare.mockRejectedValueOnce(new Error("private wallet failure"));
    const error = await f.removal.start(proxy, wallet as never, review).catch(cause => cause);
    expect(f.send).not.toHaveBeenCalled();
    expect(describeRemovalRequestError(error)).toBe(T.notSent);
    error.message = "private diagnostic appended later";
    expect(describeRemovalRequestError(error)).toBe(T.notSent);
    expect(describeRemovalRequestError(new Error(T.notSent))).toBe(T.pending);
  });

  it("moves public request details to a fresh browser as pending without a wallet or network call", async () => {
    const source = fixture(); await source.removal.start(proxy, wallet as never, review);
    source.read.mockResolvedValue({ linked: false, block: "1001", receipt: "success" }); await source.removal.check(hash);
    const text = source.removal.exportFile(hash);
    const target = fixture();
    expect(await target.removal.restore(text)).toMatchObject({ state: "pending", hash, observedBlock: null });
    expect(target.removal.read()?.history).toBeUndefined();
    expect(target.read).not.toHaveBeenCalled(); expect(target.prepare).not.toHaveBeenCalled(); expect(target.send).not.toHaveBeenCalled();
    await expect(target.removal.acknowledge(hash)).rejects.toThrow();
    target.read.mockResolvedValue({ linked: false, block: "1001", receipt: "success" });
    expect(await target.removal.check(hash)).toMatchObject({ state: "confirmed" });
    expect(target.prepare).not.toHaveBeenCalled();
  });
  it("does not overwrite any existing request or use a file for another context", async () => {
    const f = fixture(); await f.removal.start(proxy, wallet as never, review);
    const text = f.removal.exportFile(hash);
    await expect(f.removal.restore(text)).rejects.toThrow();
    expect(f.removal.read()?.hash).toBe(hash);
    const target = fixture();
    for (const patch of [{ main: proxy }, { genesisHash: hash }, { venueId: 1 }, { pallet: "VenueSettlement2" }]) {
      await expect(target.removal.restore(JSON.stringify({ ...JSON.parse(text), ...patch }))).rejects.toThrow();
    }
    expect(target.entries.size).toBe(0); expect(target.prepare).not.toHaveBeenCalled();
  });
  it("does not accept a claimed success or save an import when storage fails", async () => {
    const f = fixture();
    const text = encodeRemovalRecovery({ version: 1, main, proxy, hash, beforeBlock: "1000", createdAt: 1, observedBlock: null, state: "pending" }, config);
    await expect(f.removal.restore(JSON.stringify({ ...JSON.parse(text), state: "confirmed" }))).rejects.toThrow();
    f.storage.setItem.mockImplementation(() => { throw new Error("quota"); });
    await expect(f.removal.restore(text)).rejects.toThrow();
    expect(f.removal.read()).toBeNull(); expect(f.prepare).not.toHaveBeenCalled();
  });
  it("saves only public recovery data before sending and leaves uncertain results pending", async () => {
    const { removal, send, entries } = fixture();
    send.mockImplementation(async () => {
      expect(removal.read()).toMatchObject({ state: "pending", proxy, hash, beforeBlock: "1000" });
      expect([...entries.values()][0]).not.toMatch(/signer|signature|password|mnemonic/);
      return "unknown";
    });
    expect(await removal.start(proxy, wallet as never, review)).toMatchObject({ state: "pending" });
    expect(send).toHaveBeenCalledTimes(1);
    await expect(removal.start(proxy, wallet as never, review)).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("checks a saved request after reload without signing or sending again", async () => {
    const { removal, options, read, prepare, send } = fixture();
    await removal.start(proxy, wallet as never, review);
    read.mockResolvedValue({ linked: false, block: "1001", receipt: "success" });
    const restored = createDeviceRemoval(options);
    expect(await restored.check(hash)).toMatchObject({ state: "confirmed", observedBlock: "1001" });
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    await restored.acknowledge(hash);
    expect(restored.read()).toBeNull();
  });
  it("persists public history progress and resumes it after reload without sending", async () => {
    const f = fixture(); await f.removal.start(proxy, wallet as never, review);
    f.read.mockResolvedValue({ linked: false, block: "1200", receipt: null, history: { ...history(), signature: "must not persist" } });
    expect(await f.removal.check(hash)).toMatchObject({ state: "pending", history: history() });
    const restored = createDeviceRemoval(f.options);
    expect(restored.read()?.history).toEqual(history());
    expect([...f.entries.values()][0]).not.toContain("signature");
    await restored.check(hash);
    expect(f.read).toHaveBeenLastCalledWith(proxy, { hash, beforeBlock: "1000", history: history() }, undefined);
    expect(f.send).toHaveBeenCalledTimes(1);
    await expect(restored.acknowledge(hash)).rejects.toThrow();
  });
  it("keeps the previous cursor if saving more progress fails", async () => {
    const f = fixture(); await f.removal.start(proxy, wallet as never, review);
    f.read.mockResolvedValue({ linked: true, block: "1200", receipt: null, history: history() }); await f.removal.check(hash);
    f.read.mockResolvedValue({ linked: true, block: "1200", receipt: null, history: history("1168") });
    f.storage.setItem.mockImplementationOnce(() => { throw new Error("full"); });
    await expect(f.removal.check(hash)).rejects.toThrow();
    expect(f.removal.read()?.history?.nextBlock).toBe("1184");
  });
  it.each([null, { ...history(), nextBlock: "999" }, { ...history(), headBlock: "1001" }, { ...history(), nextHash: "wrong" }])("blocks corrupt saved history without discarding the request: %j", async (badHistory) => {
    const f = fixture(); await f.removal.start(proxy, wallet as never, review);
    const key = [...f.entries.keys()][0];
    f.entries.set(key, JSON.stringify({ ...f.removal.read(), history: badHistory }));
    expect(() => f.removal.read()).toThrow();
    await expect(f.removal.start(proxy, wallet as never, review)).rejects.toThrow();
    expect(f.send).toHaveBeenCalledTimes(1);
  });
  it("does not save late progress after the user stops a search", async () => {
    const f = fixture(); await f.removal.start(proxy, wallet as never, review);
    let finish!: (value: unknown) => void;
    f.read.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const stop = new AbortController(); const pending = f.removal.check(hash, stop.signal);
    await vi.waitFor(() => expect(f.read).toHaveBeenCalledTimes(3));
    stop.abort(); finish({ linked: false, block: "1200", receipt: null, history: history() });
    await expect(pending).rejects.toThrow();
    expect(f.removal.read()).toMatchObject({ state: "pending" });
    expect(f.removal.read()?.history).toBeUndefined();
    expect(f.send).toHaveBeenCalledTimes(1);
  });
  it("requires newer finalized absence, not a send receipt", async () => {
    const { removal, send, read } = fixture();
    send.mockResolvedValue("finalized");
    expect(await removal.start(proxy, wallet as never, review)).toMatchObject({ state: "pending" });
    read.mockResolvedValue({ linked: false, block: "1000", receipt: "success" });
    await expect(removal.check(hash)).rejects.toThrow();
    expect(removal.read()?.state).toBe("pending");
    read.mockResolvedValue({ linked: false, block: "1002", receipt: "success" });
    expect(await removal.check(hash)).toMatchObject({ state: "confirmed" });
  });
  it("keeps a failed read pending and does not allow dismissing it", async () => {
    const { removal, read } = fixture();
    await removal.start(proxy, wallet as never, review);
    read.mockRejectedValue(new Error("offline"));
    await expect(removal.check(hash)).rejects.toThrow("offline");
    await expect(removal.acknowledge(hash)).rejects.toThrow();
    expect(removal.read()?.state).toBe("pending");
  });
  it("blocks broadcasting when storage is full", async () => {
    const { removal, storage, send } = fixture();
    storage.setItem.mockImplementation(() => { throw new Error("quota"); });
    await expect(removal.start(proxy, wallet as never, review)).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
  it("keeps the pending record if saving a confirmed result fails", async () => {
    const { removal, storage, read } = fixture();
    await removal.start(proxy, wallet as never, review);
    read.mockResolvedValue({ linked: false, block: "1001", receipt: "success" });
    storage.setItem.mockImplementation(() => { throw new Error("quota"); });
    await expect(removal.check(hash)).rejects.toThrow();
    expect(removal.read()?.state).toBe("pending");
  });
  it("blocks a wrong wallet before asking it to sign", async () => {
    const { removal, prepare } = fixture();
    await expect(removal.start(proxy, { ...wallet, address: proxy } as never, review)).rejects.toThrow();
    expect(prepare).not.toHaveBeenCalled();
  });
  it("keeps the selected wallet stable while a chain read is pending", async () => {
    const { removal, prepare, read } = fixture();
    let finish!: (value: unknown) => void;
    read.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const selected = { ...wallet };
    const request = removal.start(proxy, selected as never, review);
    await vi.waitFor(() => expect(read).toHaveBeenCalled());
    selected.address = proxy;
    finish({ linked: true, block: "1000" }); await request;
    expect(prepare).toHaveBeenCalledWith(proxy, expect.objectContaining({ address: main }), review);
  });
  it("leaves no request when the signing step is declined", async () => {
    const { removal, prepare, send } = fixture();
    prepare.mockRejectedValue(new Error("declined"));
    await expect(removal.start(proxy, wallet as never, review)).rejects.toThrow();
    expect(removal.read()).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
  it("makes a finalized dispatch failure dismissible without erasing any key", async () => {
    const { removal, send } = fixture();
    send.mockResolvedValue("failed");
    expect(await removal.start(proxy, wallet as never, review)).toMatchObject({ state: "failed" });
    await removal.acknowledge(hash);
    expect(removal.read()).toBeNull();
  });
  it("retains ambiguity when sending throws, even if the request might have reached the node", async () => {
    const { removal, send } = fixture();
    send.mockRejectedValue(new Error("disconnected"));
    expect(await removal.start(proxy, wallet as never, review)).toMatchObject({ state: "pending" });
  });
  it("rejects corrupt saved data instead of allowing a new request", async () => {
    const { removal, entries, prepare } = fixture();
    await removal.start(proxy, wallet as never, review);
    entries.set([...entries.keys()][0], "{}");
    await expect(removal.start(proxy, wallet as never, review)).rejects.toThrow();
    expect(prepare).toHaveBeenCalledTimes(1);
  });
  it("isolates the saved request by wallet, chain and venue", async () => {
    const { removal, options } = fixture();
    await removal.start(proxy, wallet as never, review);
    expect(createDeviceRemoval({ ...options, main: proxy }).read()).toBeNull();
    expect(createDeviceRemoval({ ...options, config: { ...config, venueId: 1 } }).read()).toBeNull();
    expect(createDeviceRemoval({ ...options, config: { ...config, genesisHash: hash } }).read()).toBeNull();
  });
  it("does not resolve another transaction's removal while this request is still unknown", async () => {
    const { removal, read } = fixture();
    await removal.start(proxy, wallet as never, review);
    read.mockResolvedValue({ linked: false, block: "1001", receipt: null });
    expect(await removal.check(hash)).toMatchObject({ state: "pending" });
    await expect(removal.acknowledge(hash)).rejects.toThrow();
  });
  it("distinguishes a completed request from access that has since been restored", async () => {
    const { removal, read } = fixture();
    await removal.start(proxy, wallet as never, review);
    read.mockResolvedValue({ linked: true, block: "1002", receipt: "success" });
    expect(await removal.check(hash)).toMatchObject({ state: "linked" });
    await removal.acknowledge(hash);
    expect(removal.read()).toBeNull();
  });
  it("prevents two tabs from preparing or sending the same removal", async () => {
    let held = false;
    vi.stubGlobal("navigator", { locks: { request: vi.fn(async (_key, _options, action) => {
      if (held) return action(null);
      held = true;
      try { return await action({ name: "removal" }); } finally { held = false; }
    }) } });
    const { options, prepare, send } = fixture();
    let finish!: (value: unknown) => void;
    prepare.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const a = createDeviceRemoval({ ...options, lock: withRemovalLock });
    const b = createDeviceRemoval({ ...options, lock: withRemovalLock });
    const first = a.start(proxy, wallet as never, review);
    await vi.waitFor(() => expect(prepare).toHaveBeenCalledTimes(1));
    await expect(b.start(proxy, wallet as never, review)).rejects.toThrow();
    finish({ hash, send });
    await first;
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("requires browser coordination before asking the wallet to sign", async () => {
    vi.stubGlobal("navigator", {});
    const { options, prepare } = fixture();
    await expect(createDeviceRemoval({ ...options, lock: withRemovalLock }).start(proxy, wallet as never, review)).rejects.toThrow();
    expect(prepare).not.toHaveBeenCalled();
  });
});
