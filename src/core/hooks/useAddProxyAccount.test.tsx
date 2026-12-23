import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TypeRegistry } from "@polkadot/types/create";
import { hexToU8a, u8aToHex } from "@polkadot/util";
import { DeviceSetup } from "@/features/connect/DeviceSetup";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { createDeviceRegistration } from "../utils/orderbookService/venue/deviceRegistration";
import { pendingDeviceStore, type PendingDevice } from "@/lib/account/pendingDevice";
import { encodeRegistration, type ScopeInput } from "@/venue/codec";

const h = vi.hoisted(() => ({
  main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`, hash: `0x${"55".repeat(32)}`,
  multi: false, missing: "", service: {} as any, selected: vi.fn(), notification: vi.fn(), success: vi.fn(), added: vi.fn(), queued: vi.fn(),
}));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => h.service }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: h.hash, venueId: 1, pallet: "settlement" } } }));
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ wallet: h.missing === "store" ? undefined : { getPair: () => h.missing === "key" ? undefined : ({ address: h.proxy }), addFromMnemonic: h.added } }),
  useTransactionManager: () => ({ addToTxQueue: h.queued }),
}));
vi.mock("@orderbook/core/helpers", () => ({ getAddressFromMnemonic: () => h.proxy, enabledFeatures: {} }));
vi.mock("../providers/public/settings", () => ({ useSettingsProvider: () => ({ onPushNotification: h.notification }) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ onUserSelectTradingAddress: h.selected }) }));
vi.mock("./venueQueries", () => ({ refreshAccounts: async () => {} }));
import { setupFailure } from "@/lib/account/setupFailure";
import { useAddProxyAccount } from "./useAddProxyAccount";

const registry = new TypeRegistry();
const txHash = `0x${"ab".repeat(32)}`;
const markets = [{ id: "native-local:7", name: "PDEX/USDT", baseAsset: { decimal: 12, ticker: "PDEX" }, quoteAsset: { id: "local:7", decimal: 6, ticker: "USDT" } }];
const facts = { block: 1000, dailyWindow: 7200, blockTimeMs: 12000, registered: true, sponsorEligible: false, deposit: "5" };
const store = () => pendingDeviceStore(h.hash, 1, h.main);
function Harness({ resume }: { resume?: PendingDevice | null }) {
  const hook = useAddProxyAccount({ onSuccess: h.success });
  const listed = h.multi ? [...markets, { ...markets[0], id: "local:2-local:7", name: "DOT/USDT" }] : markets;
  return <DeviceSetup markets={listed as never} facts={facts} sponsorEnabled={false} quote="local:7"
    native={{ symbol: "PDEX", decimals: 12 }} onBack={vi.fn()} resume={resume?.approval}
    onEstimate={async () => "1000"} onConfirm={approval => hook.mutateAsync({ mnemonic: "test", name: "device",
      selectedWallet: (h.missing === "wallet" ? undefined : { address: h.missing === "address" ? " " : h.main, signer: h.missing === "signer" ? undefined : {} }) as never, deviceApproval: approval,
      resumeProxy: approval.checkOnly ? resume?.proxy : undefined })} />;
}
const open = (resume?: PendingDevice | null) => render(<QueryClientProvider client={new QueryClient()}><Harness resume={resume} /></QueryClientProvider>);
// Sprint 4: setup opens on the one review screen, built from D7's defaults.
const reviewAndConfirm = async () => {
  await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
};
beforeEach(() => {
  h.multi = false;
  h.missing = "";
  localStorage.clear(); vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("navigator", { ...navigator, locks: { request: async (_key: string, _options: unknown, action: (lock: unknown) => unknown) => action({}) } });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function fixture(reason = "TooManyProxies") {
  let head = 1000, installed = false, succeed = false, loseResponse = false;
  let approved: ScopeInput;
  const headers = new Map<number, ReturnType<typeof registry.createType<"Header">>>();
  for (let n = 1000; n <= 1002; n++) headers.set(n, registry.createType("Header", { number: n, parentHash: headers.get(n - 1)?.hash.toHex() ?? h.hash }));
  const headerFor = (id: unknown) => [...headers.values()].find(v => v.hash.toHex() === String(id))!;
  const dispatchError = registry.createType("DispatchError", { Module: { index: 4, error: "0x01000000" } });
  const meta = { findMetaError: () => ({ section: "settlement", name: reason, docs: ["Runtime refusal"] }) };
  const method = { section: "settlement", method: "addProxy", args: [], toHex: () => "0x0102" };
  const transaction = { isSigned: true, signer: registry.createType("MultiAddress", { Id: h.main }), hash: registry.createType("Hash", txHash), method };
  const events = vi.fn(async () => [{ phase: registry.createType("Phase", { ApplyExtrinsic: 0 }),
    event: { section: "system", method: "ExtrinsicFailed", data: [dispatchError] } }]);
  const send = vi.fn(async (callback) => {
    expect(store().read()?.transaction).toMatchObject({ hash: txHash, callHex: "0x0102", beforeBlock: String(head) });
    head = 1001;
    if (loseResponse) throw new Error("Socket closed after submission");
    if (succeed) installed = true;
    callback({ status: registry.createType("ExtrinsicStatus", { Finalized: headers.get(head)!.hash }), events: [], dispatchError: succeed ? undefined : dispatchError });
    return vi.fn();
  });
  const signed = { ...transaction, send, signAsync: vi.fn(async () => signed), registry: meta };
  const owner = vi.fn(async () => ({ isSome: installed, unwrap: () => ({ main: h.main,
    scope: { toU8a: () => hexToU8a(u8aToHex(encodeRegistration({ main: h.main, proxy: h.proxy, scope: approved, expires_at: 0 }).slice(32, -8))) } }) }));
  const at = { registry: meta, query: { system: { events }, settlement: {
    accounts: async () => ({ isSome: true }), sponsorMinimum: async () => [], proxyOwner: owner,
  } }, consts: { settlement: { venueId: 1, registrationDeposit: 10, proxyDeposit: 5, dailyWindow: 7200 } } };
  const api = { isReady: Promise.resolve(), genesisHash: registry.createType("Hash", h.hash), at: vi.fn(async () => at),
    rpc: { chain: { getFinalizedHead: async () => headers.get(head)!.hash, getHeader: async (id: unknown) => headerFor(id),
      getBlockHash: async (n: unknown) => headers.get(Number(n))!.hash,
      getBlock: vi.fn(async (id: unknown) => ({ block: { header: headerFor(id), extrinsics: [transaction] } })),
    } } };
  h.service.deviceSetup = createDeviceRegistration({ config: { genesisHash: h.hash, venueId: 1, pallet: "settlement" } as never,
    api: () => api as never, rest: {} as never, calls: { addProxy: async (_proxy: string, scope: ScopeInput) => { approved = scope; return signed; } } as never });
  return { send, signed, api, owner, events, at, transaction, setHead: (n: number) => { head = n; },
    setSuccess: () => { succeed = true; }, loseResponse: () => { loseResponse = true; } };
}

describe("device setup before a signature", () => {
  it("uses checked wallet guidance when the setup message is declined", async () => {
    const f = fixture();
    let refusal: unknown;
    h.service.deviceSetup = {
      register: async (_request: unknown, options: { main: { sign: (message: Uint8Array) => Promise<unknown> } }) => {
        try { await options.main.sign(new Uint8Array([1])); }
        catch (error) { refusal = error; throw error; }
      },
    };
    open();
    await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.errors.wallet_declined);
    expect(refusal).toMatchObject({ reason: "wallet_declined", message: T.errors.wallet_declined });
    expect(store().read()).toBeNull();
    expect(f.send).not.toHaveBeenCalled();
  });

  it("can still check an existing receipt without a signer", async () => {
    const f = fixture();
    f.loseResponse();
    const view = open();
    await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
    view.unmount();
    h.missing = "signer";
    open(store().read());
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(await screen.findByRole("button", { name: T.review })).toBeEnabled();
    expect(f.signed.signAsync).toHaveBeenCalledOnce();
    expect(f.send).toHaveBeenCalledOnce();
  });

  it.each(["store", "wallet", "key"])("keeps a saved receipt check-only with missing %s", async missing => {
    const f = fixture();
    f.loseResponse();
    const view = open();
    await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
    const saved = store().read();
    expect(saved?.transaction?.hash).toBe(txHash);
    view.unmount();
    h.missing = missing;
    open(saved);
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    const guidance = missing === "key" ? T.restoreKey : missing === "store" ? T.keyStoreUnavailable : T.walletMissing;
    expect(screen.getByRole("alert")).toHaveTextContent(guidance);
    expect(screen.getByRole("button", { name: T.check })).toBeEnabled();
    expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
    expect(store().read()).toEqual(saved);
    expect(f.signed.signAsync).toHaveBeenCalledOnce();
    expect(f.send).toHaveBeenCalledOnce();
    expect(h.added).not.toHaveBeenCalled();
  });

  it.each(["store", "wallet", "address", "signer"])("explains a missing %s without inventing a pending request", async missing => {
    const f = fixture();
    h.missing = missing;
    open();
    await reviewAndConfirm();
    const alert = await screen.findByRole("alert");
    expect(alert).not.toHaveTextContent(T.pending);
    expect(alert).toHaveTextContent(missing === "store" ? T.keyStoreUnavailable : T.walletMissing);
    expect(screen.queryByRole("button", { name: T.check })).toBeNull();
    expect(screen.getByRole("button", { name: S.confirm })).toBeEnabled();
    expect(store().read()).toBeNull();
    expect(f.signed.signAsync).not.toHaveBeenCalled();
    expect(f.send).not.toHaveBeenCalled();
    expect(h.added).not.toHaveBeenCalled();
  });
});

describe("direct setup failure recovery", () => {
  it.each([["TooManyProxies", T.errors.too_many_keys], ["DepositNotAvailable", T.errors.setup_deposit], ["FutureRefusal", T.errors.setup_rejected]])(
    "names a finalized %s rejection and requires a fresh review", async (reason, message) => {
      const f = fixture(reason); open();
      await reviewAndConfirm();
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(f.send).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: T.review })).toBeEnabled();
      expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
      expect(screen.getByLabelText(/Most per trade/)).toHaveValue("1000");
      expect(store().read()?.transaction?.hash).toBe(txHash);
      expect(h.selected).not.toHaveBeenCalled(); expect(h.notification).not.toHaveBeenCalled();
    });

  it("rechecks the exact saved receipt after reopening, then accepts a new explicit review", async () => {
    const f = fixture(); const view = open(); await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.errors.too_many_keys);
    view.unmount(); open(store().read());
    expect(screen.getByRole("button", { name: T.check })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(await screen.findByRole("button", { name: T.review })).toBeEnabled();
    expect(f.api.rpc.chain.getBlock).toHaveBeenCalled();
    expect(f.signed.signAsync).toHaveBeenCalledTimes(1);
    // The same hook checks the old failed receipt again before allowing a new submission.
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    f.setSuccess();
    await userEvent.click(screen.getByRole("button", { name: S.confirm }));
    await waitFor(() => expect(h.selected).toHaveBeenCalledTimes(1));
    expect(f.send).toHaveBeenCalledTimes(2); expect(store().read()).toBeNull();
    await waitFor(() => expect(h.success).toHaveBeenCalledWith(T.done));
    expect(h.notification).toHaveBeenCalledWith(expect.objectContaining({ message: T.done }));
    // Each signed setup extrinsic went to the chain once, from here; none was queued to be sent again.
    expect(h.queued).not.toHaveBeenCalled();
  });

  it("reopens a multi-market receipt and checks without signing twice", async () => {
    h.multi = true;
    const f = fixture();
    f.loseResponse();
    const view = open();
    await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
    const saved = store().read();
    expect(saved?.approval.scope.markets).toEqual(["native_local:7", "local:2_local:7"]);
    expect(saved?.transaction?.hash).toBe(txHash);
    view.unmount();
    open(saved);
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(await screen.findByRole("button", { name: T.review })).toBeEnabled();
    expect(f.api.rpc.chain.getBlock).toHaveBeenCalled();
    expect(f.signed.signAsync).toHaveBeenCalledOnce();
    expect(f.send).toHaveBeenCalledOnce();
  });

  it("recovers a lost send response only when a finalized receipt proves failure", async () => {
    const f = fixture(); f.loseResponse(); open(); await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
    expect(screen.queryByRole("button", { name: S.changeLimits })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(await screen.findByRole("button", { name: T.review })).toBeEnabled();
    expect(screen.getByRole("alert")).toHaveTextContent(T.errors.too_many_keys);
    expect(f.signed.signAsync).toHaveBeenCalledTimes(1);
  });

  it("keeps pruned or wrong-venue receipts pending without signing again", async () => {
    const f = fixture(); f.loseResponse(); open(); await reviewAndConfirm();
    await screen.findByRole("button", { name: T.check });
    f.api.rpc.chain.getBlock.mockRejectedValueOnce(new Error("pruned"));
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(screen.getByRole("button", { name: T.check })).toBeEnabled();
    f.at.consts.settlement.venueId = 2;
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(screen.getByRole("button", { name: T.check })).toBeEnabled();
    expect(f.send).toHaveBeenCalledTimes(1); expect(store().read()?.transaction?.hash).toBe(txHash);
  });

  it("keeps a missing receipt pending and saves its checked range", async () => {
    const f = fixture(); f.loseResponse(); open(); await reviewAndConfirm();
    await screen.findByRole("button", { name: T.check });
    const getBlock = f.api.rpc.chain.getBlock.getMockImplementation()!;
    f.api.rpc.chain.getBlock.mockImplementation(async (id) => ({ block: { ...(await getBlock(id)).block, extrinsics: [] } }));
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(screen.getByRole("alert")).toHaveTextContent(T.pending);
    expect(store().read()?.transaction?.history).toMatchObject({ nextBlock: "1000", headBlock: "1001" });
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(f.signed.signAsync).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: T.review })).toBeNull();
  });

  it.each([[undefined, "direct", false], [2, "sponsored", false], [2, "direct", true]] as const)(
    "only version 2 direct records prove no submission without a hash (%s, %s)", async (version, mode, retryable) => {
      const f = fixture();
      store().write({ ...(version ? { version } : {}), proxy: h.proxy, approval: { mode,
        scope: { markets: ["native_local:7"], max_order_notional: "100", daily_notional: "500", expires_at: 9000 } } });
      open(store().read()); await userEvent.click(screen.getByRole("button", { name: T.check }));
      expect(screen.getByRole("button", { name: retryable ? T.review : T.check })).toBeEnabled();
      expect(f.signed.signAsync).not.toHaveBeenCalled(); expect(h.selected).not.toHaveBeenCalled();
    });

  it("offers a fresh review if only the first transaction of two-step setup finished", async () => {
    const f = fixture(); f.setHead(1001);
    f.transaction.method.method = "register";
    f.events.mockResolvedValue([{ phase: registry.createType("Phase", { ApplyExtrinsic: 0 }),
      event: { section: "system", method: "ExtrinsicSuccess", data: [] } }]);
    store().write({ version: 2, proxy: h.proxy, approval: { mode: "direct",
      scope: { markets: ["native_local:7"], max_order_notional: "100", daily_notional: "500", expires_at: 9000 } },
      transaction: { hash: txHash, beforeBlock: "1000", callHex: "0x0102", step: "register" } });
    open(store().read()); await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(await screen.findByRole("button", { name: T.review })).toBeEnabled();
    expect(screen.getByRole("alert")).toHaveTextContent(T.errors.setup_incomplete);
    expect(f.signed.signAsync).not.toHaveBeenCalled();
  });

  it("never sends if the signed transaction cannot be saved", async () => {
    const f = fixture(); const realSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (key, text) {
      if (JSON.parse(text).transaction) throw new Error("quota");
      realSet.call(this, key, text);
    });
    open(); await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
    expect(f.signed.signAsync).toHaveBeenCalledTimes(1); expect(f.send).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(await screen.findByRole("button", { name: T.review })).toBeEnabled();
    expect(screen.getByRole("alert")).toHaveTextContent(T.errors.setup_not_sent);
  });

  it("stops before signing when another tab holds the setup lock", async () => {
    const f = fixture();
    vi.stubGlobal("navigator", { locks: { request: async (_key: string, _opts: unknown, cb: (lock: null) => unknown) => cb(null) } });
    open(); await reviewAndConfirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.otherTab);
    expect(f.signed.signAsync).not.toHaveBeenCalled();
  });
});

it("surfaces a lost setup reply without logging the underlying wallet error", async () => {
  const f = fixture();
  f.loseResponse();
  open();
  await reviewAndConfirm();
  expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
  expect(console.log).not.toHaveBeenCalled();
});

it("asks for a review of the limits before any key is made without one", async () => {
  const failed = vi.fn();
  const { result } = renderHook(() => useAddProxyAccount({ onSuccess: h.success, onError: failed }), {
    wrapper: ({ children }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>,
  });
  await expect(result.current.mutateAsync({ mnemonic: "test", name: "device", selectedWallet: { address: h.main, signer: {} } as never })).rejects.toThrow();
  expect(setupFailure(failed.mock.calls[0][0])).toEqual({ text: T.reviewFirst, uncertain: false });
  expect(h.added).not.toHaveBeenCalled();
});
