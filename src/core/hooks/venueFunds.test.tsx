import { COLLECT } from "@/copy/collect";
import { DEVICE_SETUP as SETUP } from "@/copy/deviceSetup";
import { ADD_FUNDS } from "@/copy/addFunds";
import { venueConfig } from "@/config/venue";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { QUERY_KEYS } from "../constants";
import { VenueError } from "@/venue/errors";
import { LOCAL_DEPOSIT_LIMIT as L } from "@/copy/localDepositLimit";
import { readLocalDepositLimit } from "../utils/orderbookService/venue/localDepositLimit";
vi.mock("../utils/orderbookService/venue/localDepositLimit", () => ({ readLocalDepositLimit: vi.fn() }));

/*
 * The funds and trading-account paths on the settlement pallet: what each
 * builds, who signs it, what it refreshes, and what it refuses before asking a
 * wallet for anything. The chain calls are real hooks over a fake venue; a
 * signed call "finalises" the moment it is sent.
 */
const sent: string[] = [];
const signedBy: string[] = [];
const extrinsic = (name: string) => ({
  name,
  signAsync: vi.fn(async (address: string) => {
    signedBy.push(address);
    return {
      hash: { toHex: () => `0x${name}` },
      send: (cb: (r: unknown) => void) => {
        sent.push(name);
        cb({ status: { isFinalized: true, isInBlock: true }, events: [], dispatchError: undefined });
        return Promise.resolve(() => undefined);
      },
    };
  }),
  signAndSend: vi.fn((address: string, _o: unknown, cb: (r: unknown) => void) => {
    signedBy.push(address);
    sent.push(name);
    cb({ status: { isFinalized: true, isInBlock: true }, events: [], dispatchError: undefined });
    return Promise.resolve(() => undefined);
  }),
  hash: { toHex: () => `0x${name}` },
});

const VQ = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };
const account = {
  withdraw: vi.fn(async () => ({ seq: 1, logged: true, rejected: null, outcome: [] })),
  withdrawals: vi.fn(async () => [] as unknown[]),
  deposits: vi.fn(async () => [] as unknown[]),
  claim: vi.fn(async ({ index }: { index: number }) => extrinsic(`claim-${index}`)),
};
let registered = false;
const venue = {
  // Durable storage and cross-tab behavior use the real service in depositRecovery.test.ts.
  depositRecovery: vi.fn(() => ({ start: async (prepare: () => Promise<{ send: () => Promise<unknown> }>) => (await prepare()).send() })),
  depositAnchor: vi.fn(async () => ({ beforeBlock: "1000", beforeHash: `0x${"33".repeat(32)}` })),
  deviceRemoval: vi.fn(() => ({ start: vi.fn(async (proxy: string) => ({ state: "confirmed", main: profile.selectedAddresses.mainAddress, proxy })) })),
  deviceSetup: { register: vi.fn(async () => undefined), check: vi.fn(async () => ({ state: "ready" })) },
  markets: vi.fn(async () => ({ markets: [], assets: [VQ], lookup: new Map() })),
  registered: vi.fn(async () => registered),
  forget: vi.fn(),
  account: vi.fn(() => account),
  connection: vi.fn(() => ({ isReady: Promise.resolve({ events: {}, genesisHash: { toHex: () => venueConfig.ok ? venueConfig.config.genesisHash : "" } }) })),
  calls: {
    register: vi.fn(async () => extrinsic("register")),
    addProxy: vi.fn(async (proxy: string) => extrinsic(`addProxy:${proxy}`)),
    // The testnet's runtime has no utility.batchAll.
    batch: vi.fn(async (_calls: { name: string }[]): Promise<ReturnType<typeof extrinsic> | null> => null),
    removeProxy: vi.fn(async (proxy: string) => extrinsic(`removeProxy:${proxy}`)),
    deposit: vi.fn(async (asset: string, units: bigint) => extrinsic(`deposit:${asset}:${units}`)),
  },
};
vi.mock("../utils/orderbookService/venue/service", () => ({
  venueService: () => venue,
  walletKey: (address: string, signer: unknown) => ({ address, signer }),
}));

const signer = { signRaw: vi.fn() };
const wallet = {
  addFromMnemonic: vi.fn(() => ({ pair: { address: "5NewKey", toJson: vi.fn() } })),
  remove: vi.fn(),
  getPair: vi.fn(() => undefined as unknown),
};
const deviceState = { write: vi.fn(), clear: vi.fn(), read: vi.fn(), lock: async <R,>(action: () => Promise<R>) => action() };
vi.mock("./useDeviceSetup", () => ({ deviceSetupStore: () => deviceState }));
const profile = {
  selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Trade" },
  getSigner: vi.fn(() => signer),
  onUserSelectTradingAddress: vi.fn(async () => undefined),
  onUserLogout: vi.fn(),
  onUserResetTradingAddress: vi.fn(),
};
const toast = { onHandleError: vi.fn(), onHandleAlert: vi.fn(), onHandleInfo: vi.fn(), onPushNotification: vi.fn() };
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ wallet, localAddresses: ["5Trade"], isReady: true }),
  useTransactionManager: () => ({ addToTxQueue: vi.fn() }),
}));
// The key's address only; deriving it needs the crypto wasm, which is not what is under test.
vi.mock("@orderbook/core/helpers", async (actual) => ({
  ...(await actual<Record<string, unknown>>()),
  getAddressFromMnemonic: () => "5NewKey",
}));
vi.mock("../providers/user/profile", () => ({ useProfile: () => profile }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => profile }));
vi.mock("../providers/public/settings", () => ({ useSettingsProvider: () => toast }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => toast }));

const { useDeposit } = await import("./useDeposit");
const { useWithdraw } = await import("./useWithdraw");
const { useTransactions } = await import("./useTransactions");
const { useAddProxyAccount } = await import("./useAddProxyAccount");
const { useRemoveProxyAccount } = await import("./useRemoveProxyAcccount");
const { WithdrawsProvider } = await import("../providers/user/withdrawsProvider/provider");
const { useWithdrawsProvider } = await import("../providers/user/withdrawsProvider/useWithdrawsProvider");

const funding = { address: "5Main", signer: { signPayload: vi.fn() } };
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const stale = (key: unknown[]) => client.getQueryState(key)?.isInvalidated;
afterEach(() => { client.clear(); vi.useRealTimers(); });

beforeEach(() => {
  vi.clearAllMocks();
  sent.length = 0;
  signedBy.length = 0;
  registered = false;
  vi.mocked(readLocalDepositLimit).mockReset().mockResolvedValue({ balance: 10n ** 30n, minimum: 1n, max: 10n ** 30n - 1n, blocked: null });
  wallet.getPair.mockReturnValue(undefined);
  deviceState.read.mockReset().mockReturnValue(null);
  profile.selectedAddresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(QUERY_KEYS.tradingBalances("5Main"), []);
  client.setQueryData(QUERY_KEYS.proxyAccounts(["5Main"]), []);
});

describe("useDeposit", () => {
  it("returns a structured minimum without relying on a wallet error string", async () => {
    vi.mocked(readLocalDepositLimit).mockResolvedValue({ balance: 1n, minimum: 1_250_000n, max: 0n, blocked: "minimum" });
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ asset: { id: "local:7" }, amount: "2", account: funding as never }))
        .rejects.toMatchObject({ minimum: "1.25", ticker: "VQ", message: L.keep("1.25", "VQ") });
    });
  });

  it("never signs after a timed-out limit read answers late", async () => {
    vi.useFakeTimers();
    let finish!: (value: Awaited<ReturnType<typeof readLocalDepositLimit>>) => void;
    vi.mocked(readLocalDepositLimit).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const { result } = renderHook(() => useDeposit(), { wrapper });
    let failure: unknown;
    await act(async () => {
      void result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never }).catch(e => { failure = e; });
      await vi.advanceTimersByTimeAsync(10_001);
    });
    expect(failure).toBeInstanceOf(Error);
    await act(async () => finish({ balance: 10_000_000n, minimum: 1n, max: 9_999_999n, blocked: null }));
    expect(venue.calls.deposit).not.toHaveBeenCalled(); expect(signedBy).toEqual([]); expect(sent).toEqual([]);
  });
  it.each(["assetFrozen", "accountFrozen", "inactive", "minimum"] as const)("rechecks %s before asking the wallet to sign", async blocked => {
    vi.mocked(readLocalDepositLimit).mockResolvedValue({ balance: 10_000_000n, minimum: 1_000_000n, max: 0n, blocked });
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ asset: { id: "local:7" }, amount: "2", account: funding as never })).rejects.toThrow(); });
    expect(readLocalDepositLimit).toHaveBeenCalledWith(expect.anything(), "5Main", "local:7", expect.any(AbortSignal));
    expect(signedBy).toEqual([]); expect(sent).toEqual([]);
  });
  it("refuses stale Max and unreadable limits before signing, but accepts the exact live maximum", async () => {
    const limitKey = ["localDepositLimit", "chain", "node", "1", "5Main", "local:7"];
    client.setQueryData(limitKey, { max: 3_000_001n });
    expect(stale(limitKey)).toBe(false);
    vi.mocked(readLocalDepositLimit).mockResolvedValue({ balance: 3_000_001n, minimum: 1_000_000n, max: 2_000_001n, blocked: null });
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ asset: { id: "local:7" }, amount: "2.000002", account: funding as never })).rejects.toThrow(L.changed); });
    expect(stale(limitKey)).toBe(true);
    expect(signedBy).toEqual([]); expect(sent).toEqual([]);
    vi.mocked(readLocalDepositLimit).mockRejectedValueOnce(Error(L.failed));
    await act(async () => { await expect(result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never })).rejects.toThrow(L.failed); });
    expect(signedBy).toEqual([]); expect(sent).toEqual([]);
    await act(() => result.current.mutateAsync({ asset: { id: "local:7" }, amount: "2.000001", account: funding as never }));
    expect(signedBy).toEqual(["5Main"]); expect(sent).toEqual(["deposit:local:7:2000001"]);
  });
  it("provides the signed transfer reference at broadcast before the network answers", async () => {
    const onBroadcast = vi.fn(() => { expect(sent).toEqual([]); });
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(() => result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never, onBroadcast }));
    expect(onBroadcast).toHaveBeenCalledWith("0xdeposit:local:7:1000000");
    expect(sent).toEqual(["deposit:local:7:1000000"]);
  });
  it("hands the signed deposit to durable storage before its broadcast can run", async () => {
    const onBroadcast = vi.fn();
    const canSend = vi.fn(() => true);
    const start = vi.fn(async (prepare: () => Promise<{ send: () => Promise<unknown> }>) => {
      const prepared = await prepare();
      expect(prepared).toMatchObject({ assetId: "local:7", units: "2500001", decimals: 6, ticker: "VQ", beforeBlock: "1000" });
      expect(signedBy).toEqual(["5Main"]); expect(sent).toEqual([]);
      throw Error("record write refused");
    });
    venue.depositRecovery.mockReturnValueOnce({ start });
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ asset: { id: "local:7" }, amount: "2.500001", account: funding as never, canSend, onBroadcast })).rejects.toThrow("record write refused"); });
    expect(venue.depositRecovery).toHaveBeenCalledWith("5Main");
    expect(onBroadcast).not.toHaveBeenCalled();
    expect(start).toHaveBeenCalledWith(expect.any(Function), canSend); expect(sent).toEqual([]);
  });
  it("ends a stalled preparation without signing when the late connection finally answers", async () => {
    vi.useFakeTimers();
    let ready!: (value: unknown) => void;
    venue.connection.mockReturnValueOnce({ isReady: new Promise(resolve => { ready = resolve; }) } as never);
    const { result } = renderHook(() => useDeposit(), { wrapper });
    let failure: unknown;
    await act(async () => {
      void result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never }).catch(e => { failure = e; });
      await vi.advanceTimersByTimeAsync(10_001);
    });
    expect(failure).toBeInstanceOf(Error);
    await act(async () => { ready({ genesisHash: { toHex: () => venueConfig.ok ? venueConfig.config.genesisHash : "" } }); });
    expect(venue.calls.deposit).not.toHaveBeenCalled(); expect(signedBy).toEqual([]); expect(sent).toEqual([]);
  });
  it("does not ask the wallet to sign while the network records a halt", async () => {
    const connection = (halted: unknown) => ({ isReady: Promise.resolve({
      genesisHash: { toHex: () => venueConfig.ok ? venueConfig.config.genesisHash : "" }, query: { venueSettlement: { halted } } }) }) as never;
    const { result } = renderHook(() => useDeposit(), { wrapper });
    const send = () => result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never });
    venue.connection.mockReturnValueOnce(connection(async () => ({ toJSON: () => true })));
    await act(async () => { await expect(send()).rejects.toThrow(ADD_FUNDS.halted); });
    expect(venue.calls.deposit).not.toHaveBeenCalled(); expect(signedBy).toEqual([]);
    venue.connection.mockReturnValueOnce(connection(async () => { throw Error("offline"); }));
    await act(async () => { await send(); });
    expect(signedBy).toEqual(["5Main"]);
  });
  it("refuses to ask for a signature when the RPC reports another chain", async () => {
    venue.connection.mockReturnValueOnce({ isReady: Promise.resolve({ genesisHash: { toHex: () => `0x${"ff".repeat(32)}` } }) } as never);
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never })).rejects.toThrow(); });
    expect(venue.calls.deposit).not.toHaveBeenCalled(); expect(signedBy).toEqual([]);
  });
  it("keeps an exact decimal string through the real smallest-unit conversion", async () => {
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(() => result.current.mutateAsync({ asset: { id: "local:7" }, amount: "9007199254740993.000001", account: funding as never }));
    expect(venue.calls.deposit).toHaveBeenCalledWith("local:7", 9007199254740993000001n);
    expect(signedBy).toEqual(["5Main"]);
  });
  it("deposits whole units, cut to the asset's places, signed by the funding wallet", async () => {
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(() => result.current.mutateAsync({ asset: { id: "local:7" }, amount: 2.5000009, account: funding as never }));
    expect(venue.calls.deposit).toHaveBeenCalledWith("local:7", 2_500_000n);
    expect(sent).toEqual(["deposit:local:7:2500000"]);
    expect(signedBy).toEqual(["5Main"]);
    expect(stale(QUERY_KEYS.tradingBalances("5Main"))).toBe(true);
  });

  it.each([{ decimal: 1.5 }, { decimal: -1 }, { decimal: 39 }, { ticker: " " }])(
    "checks refreshed deposit coin details before signing with %j", async change => {
      venue.markets.mockResolvedValueOnce({ markets: [], assets: [{ ...VQ, ...change }], lookup: new Map() });
      const { result } = renderHook(() => useDeposit(), { wrapper });
      await act(async () => {
        await expect(result.current.mutateAsync({ asset: { id: VQ.id }, amount: "1", account: funding as never }))
          .rejects.toThrow(ADD_FUNDS.coinDetails);
      });
      expect(venue.calls.deposit).not.toHaveBeenCalled();
      expect(signedBy).toEqual([]);
    }
  );

  it.each([
    ["missing wallet", "local:7", "1", "", ADD_FUNDS.connect],
    ["missing coin", "local:9", "1", funding.address, ADD_FUNDS.coinDetails],
    ["less than one unit", "local:7", "0.0000001", funding.address, ADD_FUNDS.precise],
    ["bad suffix", "local:7", "1.234567junk", funding.address, ADD_FUNDS.precise],
  ])("shows deposit guidance for %s without signing", async (_, id, amount, address, message) => {
    const { result } = renderHook(() => useDeposit(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ asset: { id }, amount, account: { ...funding, address } as never })).rejects.toThrow(message);
    });
    expect(venue.calls.deposit).not.toHaveBeenCalled();
    expect(signedBy).toEqual([]);
    expect(sent).toEqual([]);
  });
});

describe("useWithdraw", () => {
  it("asks the venue with the funding wallet as the signer", async () => {
    const { result } = renderHook(() => useWithdraw(), { wrapper });
    await act(() => result.current.mutateAsync({ asset: "local:7", amount: "1.5" }));
    expect(account.withdraw).toHaveBeenCalledWith({ asset: "local:7", amount: "1.5" }, { address: "5Main", signer }, expect.objectContaining({ beforeSign: expect.any(Function), beforeSend: expect.any(Function) }));
    expect(toast.onHandleAlert).not.toHaveBeenCalled();
  });
});

describe("useTransactions", () => {
  it.each([["DEPOSIT", "WITHDRAW"], ["WITHDRAW", "DEPOSIT"]] as const)(
    "keeps the first offline %s read pending while preserving a completed %s read", async (waiting, cached) => {
      client.setQueryData(QUERY_KEYS.transactions("5Main", cached), { data: [], checkedAt: 0 });
      const online = onlineManager.isOnline();
      onlineManager.setOnline(false);
      const view = renderHook(() => useTransactions(), { wrapper });
      try {
        const state = () => view.result.current;
        expect(state().isDepositLoading).toBe(waiting === "DEPOSIT");
        expect(state().isWithdrawLoading).toBe(waiting === "WITHDRAW");
        expect(cached === "DEPOSIT" ? state().depositCheckedAt : state().withdrawCheckedAt).toBe(0);
        expect(account.deposits).not.toHaveBeenCalled();
        expect(account.withdrawals).not.toHaveBeenCalled();
        account.deposits.mockResolvedValue([]);
        account.withdrawals.mockResolvedValue([]);
        await act(async () => onlineManager.setOnline(true));
        await waitFor(() => expect(state().loading).toBe(false));
        expect(state().depositCheckedAt).toBeDefined();
        expect(state().withdrawCheckedAt).toBeDefined();
      } finally { view.unmount(); onlineManager.setOnline(online); }
    });

  it("lists the venue's deposits and withdrawals", async () => {
    account.deposits.mockResolvedValue([{ txType: "DEPOSIT", amount: 5, status: "CONFIRMED", timestamp: new Date(Number.NaN) }]);
    account.withdrawals.mockResolvedValue([{ txType: "WITHDRAW", amount: 1, status: "READY: slow lane", timestamp: new Date(Number.NaN) }]);
    const { result } = renderHook(() => useTransactions(), { wrapper });
    await waitFor(() => expect(result.current.allWithdrawals).toHaveLength(1));
    expect(result.current.deposits.map((d) => d.amount)).toEqual([5]);
    expect(result.current.isWithdrawError).toBe(false);
  });

  it("calls the withdrawals unknown, not empty, without a trading account to read them", () => {
    profile.selectedAddresses = { mainAddress: "5Main", tradeAddress: "" };
    const { result } = renderHook(() => useTransactions(), { wrapper });
    expect(result.current.isWithdrawError).toBe(true);
    expect(account.withdrawals).not.toHaveBeenCalled();
  });
});

describe("trading accounts on the settlement pallet", () => {
  const hooks = () => ({
    onSetTempMnemonic: vi.fn(),
  });
  const MNEMONIC = "bottom drive obey lake curtain smoke basket hold race lonely fit walk";

  it("keeps a scoped key before sending, keeps uncertain setup saved, and does not select it yet", async () => {
    const scope = { markets: ["native_local:7"], max_order_notional: "100", daily_notional: "500", expires_at: 9000 };
    venue.deviceSetup.register.mockImplementationOnce(async () => {
      expect(wallet.addFromMnemonic).toHaveBeenCalled();
      expect(deviceState.write).toHaveBeenCalledWith({ version: 2, proxy: "5NewKey", approval: { mode: "sponsored", scope } });
      expect(profile.onUserSelectTradingAddress).not.toHaveBeenCalled();
      throw new VenueError({ kind: "network", reason: "setup_pending", message: "waiting" });
    });
    const { result } = renderHook(() => useAddProxyAccount(hooks()), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ mnemonic: MNEMONIC, name: "device", selectedWallet: funding as never,
        deviceApproval: { mode: "sponsored", scope } })).rejects.toMatchObject({ reason: "setup_pending" });
    });
    expect(deviceState.clear).not.toHaveBeenCalled();
    expect(profile.onUserSelectTradingAddress).not.toHaveBeenCalled();
    expect(venue.calls.addProxy).not.toHaveBeenCalled();

    wallet.getPair.mockReturnValue({ address: "5NewKey" });
    deviceState.read.mockReturnValue({ version: 2, proxy: "5NewKey", approval: { mode: "sponsored", scope } });
    wallet.addFromMnemonic.mockClear();
    await act(() => result.current.mutateAsync({ mnemonic: "", resumeProxy: "5NewKey", name: "device", selectedWallet: funding as never,
      deviceApproval: { mode: "sponsored", scope, checkOnly: true } }));
    expect(venue.deviceSetup.check).toHaveBeenLastCalledWith({ main: "5Main", proxy: "5NewKey", scope }, undefined);
    expect(venue.deviceSetup.register).toHaveBeenCalledTimes(1);
    expect(wallet.addFromMnemonic).not.toHaveBeenCalled();
    expect(profile.onUserSelectTradingAddress).toHaveBeenCalledWith({ tradeAddress: "5NewKey", isNew: true });
    expect(deviceState.clear).toHaveBeenCalledOnce();
  });

  /*
    Review of sprint 4 (high): without a reviewed approval the hook still called
    addProxy(proxy) with NO scope, an unlimited key. No path may register one.
    The three tests that exercised that path (register then add, batchAll, add
    only) were deleted with it; deviceRegistration.test.ts covers both shapes for
    the reviewed path.
  */
  it("explains why saved setup cannot be submitted as a new approval", async () => {
    const { result } = renderHook(() => useAddProxyAccount(hooks()), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ mnemonic: "", name: "device", selectedWallet: funding as never,
        resumeProxy: "5NewKey", deviceApproval: { mode: "direct", scope: { markets: ["native_local:7"] } } }))
        .rejects.toMatchObject({ message: SETUP.checkSaved });
    });
    expect(venue.deviceSetup.register).not.toHaveBeenCalled();
    expect(wallet.addFromMnemonic).not.toHaveBeenCalled();
  });

  it("refuses to set up a key without reviewed limits, and sends or keeps nothing", async () => {
    const { result } = renderHook(() => useAddProxyAccount(hooks()), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ mnemonic: MNEMONIC, name: "n", password: "", selectedWallet: funding as never }))
        .rejects.toMatchObject({ kind: "invalid", message: SETUP.reviewFirst });
    });
    expect(sent).toEqual([]);
    expect(venue.calls.addProxy).not.toHaveBeenCalled();
    expect(wallet.addFromMnemonic).not.toHaveBeenCalled();
    expect(profile.onUserSelectTradingAddress).not.toHaveBeenCalled();
  });

  it("never hands the recovery phrase to the provider after a reviewed setup", async () => {
    // Review of sprint 4 (medium): the phrase was put in the provider's tempMnemonic, read by nothing.
    const scope = { markets: ["native_local:7"], max_order_notional: "100", daily_notional: "500", expires_at: 9000 };
    const callbacks = hooks();
    const { result } = renderHook(() => useAddProxyAccount(callbacks), { wrapper });
    await act(() => result.current.mutateAsync({ mnemonic: MNEMONIC, name: "device", selectedWallet: funding as never,
      deviceApproval: { mode: "sponsored", scope } }));
    // Positive twin: setup did finish and selected the key.
    expect(profile.onUserSelectTradingAddress).toHaveBeenCalledWith({ tradeAddress: "5NewKey", isNew: true });
    expect(callbacks.onSetTempMnemonic).not.toHaveBeenCalled();
  });

  it("uses confirmed removal to end trading without deleting the local key or logging out the wallet", async () => {
    profile.selectedAddresses = { mainAddress: `0x${"11".repeat(32)}`, tradeAddress: `0x${"22".repeat(32)}` };
    const selectedWallet = { ...funding, address: profile.selectedAddresses.mainAddress };
    const { result } = renderHook(() => useRemoveProxyAccount({}), { wrapper });
    await act(() => result.current.mutateAsync({ proxy: profile.selectedAddresses.tradeAddress, selectedWallet: selectedWallet as never,
      review: { main: selectedWallet.address, proxy: profile.selectedAddresses.tradeAddress, genesisHash: `0x${"33".repeat(32)}`,
        venueId: 0, fee: "1", symbol: "UNIT", decimals: 12, callHex: "0x0102", specVersion: "1", transactionVersion: "1", tokenSource: "settings", quotedAt: Date.now() } }));
    expect(venue.deviceRemoval).toHaveBeenCalledWith(selectedWallet.address);
    expect(venue.forget).toHaveBeenCalledWith(profile.selectedAddresses.tradeAddress);
    expect(wallet.remove).not.toHaveBeenCalled();
    expect(profile.onUserLogout).not.toHaveBeenCalled();
    expect(profile.onUserResetTradingAddress).toHaveBeenCalledTimes(1);
  });
});

describe("reviewed collection calls", () => {
  const main = "0x" + "11".repeat(32);
  const payer = { ...funding, address: main };
  const leaf = (index: number) => ({ index, asset: "native", units: "5" });
  const ready = (sid: number, index: number, status = "READY: slow lane") => ({
    snapshot_id: sid, index, status, asset: { id: "native", decimal: 0 }, amountText: "5",
  });
  let price = 4n;
  let funds = 100n;
  let approved: (() => Promise<void>) | undefined;
  let signedMethod: string | undefined;
  let finalEvents: { event: { section: string; method: string } }[] = [];
  const claim = (index: number) => {
    const tx = extrinsic(`claim-${index}`);
    return { ...tx, method: { toHex: () => "0x" + index.toString(16).padStart(2, "0") },
      paymentInfo: vi.fn(async () => ({ partialFee: price })),
      signAsync: vi.fn(async (address: string) => {
        const signed = await tx.signAsync(address);
        await approved?.();
        return { ...signed, method: { toHex: () => signedMethod ?? "0x" + index.toString(16).padStart(2, "0") }, send: (cb: (value: unknown) => void) => {
          sent.push(`claim-${index}`);
          cb({ status: { isFinalized: true }, events: finalEvents });
          return Promise.resolve(() => {});
        } };
      }),
    };
  };
  function panel() {
    return renderHook(() => useWithdrawsProvider(), {
      wrapper: ({ children }) => <QueryClientProvider client={client}><WithdrawsProvider>{children}</WithdrawsProvider></QueryClientProvider>,
    });
  }
  beforeEach(() => {
    price = 4n; funds = 100n; approved = undefined; signedMethod = undefined;
    finalEvents = [{ event: { section: "system", method: "ExtrinsicSuccess" } }];
    profile.selectedAddresses.mainAddress = main;
    const config = venueConfig.ok ? venueConfig.config : null;
    venue.connection.mockReturnValue({ isReady: Promise.resolve({
      events: {}, genesisHash: { toHex: () => config!.genesisHash },
      consts: { venueSettlement: { venueId: config!.venueId }, balances: { existentialDeposit: 1n } },
      runtimeVersion: { specVersion: 1, transactionVersion: 1 }, rpc: { system: { properties: async () => ({
        tokenSymbol: { isSome: false }, tokenDecimals: { isSome: false },
      }) } }, query: { system: { account: async () => ({ data: { free: funds, reserved: 0n, frozen: 0n } }) } },
    }) } as never);
    account.claim.mockImplementation(async ({ index }) => claim(index));
  });
  afterEach(() => {
    venue.connection.mockImplementation(() => ({ isReady: Promise.resolve({ events: {}, genesisHash: { toHex: () => venueConfig.ok ? venueConfig.config.genesisHash : "" } }) }));
    account.claim.mockImplementation(async ({ index }) => extrinsic(`claim-${index}`));
  });
  it("prices without signing and collects only the reviewed ready leaves from the selected snapshot", async () => {
    account.withdrawals.mockResolvedValue([ready(2, 0), ready(2, 1, "DISPUTED: held"), ready(2, 3), ready(5, 0)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(0), leaf(3)] });
    expect(review.fee).toBe("8"); expect(sent).toEqual([]);
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review }));
    expect(sent).toEqual(["claim-0", "claim-3"]);
    expect(signedBy).toEqual([main, main]);
    expect(toast.onHandleError).not.toHaveBeenCalled();
  });
  it.each(["fee", "funds", "wallet", "held", "method"])("holds collection when the reviewed terms change (%s)", async kind => {
    account.withdrawals.mockResolvedValue([ready(2, 1)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] });
    if (kind === "fee") price++;
    if (kind === "funds") funds = 4n;
    if (kind === "held") account.withdrawals.mockResolvedValue([ready(2, 1, "DISPUTED: held")]);
    if (kind === "method") account.claim.mockImplementationOnce(async () => claim(3));
    const selectedWallet = kind === "wallet" ? { ...payer, address: "0x" + "33".repeat(32) } : payer;
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: selectedWallet as never, sid: 2, review }));
    expect(sent).toEqual([]); expect(toast.onHandleError).toHaveBeenCalled();
  });
  it.each(["read", "wallet"])("keeps private %s errors out of collection alerts and provider state", async stage => {
    account.withdrawals.mockResolvedValue([ready(2, 1)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] });
    const error = new Error("private account details from provider");
    if (stage === "read") account.withdrawals.mockRejectedValueOnce(error);
    else approved = async () => { throw error; };
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review }));
    const message = stage === "read" ? COLLECT.quoteFailed : COLLECT.failed;
    expect(toast.onHandleError.mock.calls).toEqual([[message]]);
    expect(result.current.error).toBe(message);
    expect(result.current.claimsInLoading).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("keeps the changed fee remedy when review fails before signing", async () => {
    account.withdrawals.mockResolvedValue([ready(2, 1)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] });
    price++;
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review }));
    expect(toast.onHandleError).toHaveBeenCalledWith(COLLECT.quoteChanged);
    expect(result.current.error).toBe(COLLECT.quoteChanged);
    expect(signedBy).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("removes private node details from the initial collection fee rejection", async () => {
    account.withdrawals.mockRejectedValueOnce(Error("private node details"));
    const { result } = panel();
    await expect(result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] }))
      .rejects.toEqual(Error(COLLECT.quoteFailed));
    expect(signedBy).toEqual([]);
  });
  it("preserves the changed send remedy on the initial collection read", async () => {
    account.withdrawals.mockResolvedValue([ready(2, 1, "DISPUTED: held")]);
    const { result } = panel();
    await expect(result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] }))
      .rejects.toEqual(Error(COLLECT.quoteChanged));
  });
  it("reports a finalized refusal separately from an uncertain collection", async () => {
    finalEvents = [{ event: { section: "system", method: "ExtrinsicFailed" } }];
    account.withdrawals.mockResolvedValue([ready(2, 1)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] });
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review }));
    expect(sent).toEqual(["claim-1"]);
    expect(toast.onHandleError).toHaveBeenCalledWith(COLLECT.failed);
    expect(result.current.error).toBe(COLLECT.failed);
  });
  it("sends only the same call bytes that were priced and reviewed", async () => {
    account.withdrawals.mockResolvedValue([ready(2, 1)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] });
    signedMethod = "0x02";
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review }));
    expect(signedBy).toEqual([main]);
    expect(sent).toEqual([]);
  });
  it("holds a late wallet approval after the collector leaves the page", async () => {
    account.withdrawals.mockResolvedValue([ready(2, 1)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1)] });
    let current = true;
    approved = async () => { current = false; };
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review, isCurrent: () => current }));
    expect(signedBy).toEqual([main]);
    expect(sent).toEqual([]);
  });
  it("keeps a missing finalized receipt uncertain and leaves the other reviewed leaf alone", async () => {
    finalEvents = [];
    account.withdrawals.mockResolvedValue([ready(2, 1), ready(2, 2)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(1), leaf(2)] });
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review }));
    expect(sent).toEqual(["claim-1"]);
    expect(toast.onHandleError).toHaveBeenCalledWith("We could not confirm the call. Check History before you try again.");
  });
  it("checks the next leaf again after a partial collection and stops when its fee rises", async () => {
    account.withdrawals.mockResolvedValue([ready(2, 0), ready(2, 3)]);
    const { result } = panel();
    const review = await result.current.onQuoteClaimFee({ main, sid: 2, leaves: [leaf(0), leaf(3)] });
    account.claim.mockImplementation(async ({ index }) => {
      const tx = claim(index);
      if (index === 3 && sent.length) price = 9n;
      return tx;
    });
    await act(() => result.current.onFetchClaimWithdraw({ selectedWallet: payer as never, sid: 2, review }));
    expect(sent).toEqual(["claim-0"]);
    expect(toast.onHandleError).toHaveBeenCalledWith(COLLECT.partial);
    expect(result.current.error).toBe(COLLECT.partial);
  });
});

it("does not announce a deposit as ready when the finalized event is missing", async () => {
  const { result } = renderHook(() => useDeposit(), { wrapper });
  let outcome: unknown;
  await act(async () => { outcome = await result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never }); });
  expect(outcome).toMatchObject({ state: "unknown" });
  expect(toast.onHandleAlert).not.toHaveBeenCalled();
});

it("does not broadcast a deposit after a delayed wallet answer belongs to a different page", async () => {
  let live = true; let sign!: (v: unknown) => void;
  const send = vi.fn();
  venue.calls.deposit.mockResolvedValueOnce({ signAsync: () => new Promise(r => { sign = r; }) } as never);
  const { result } = renderHook(() => useDeposit(), { wrapper });
  let pending!: Promise<unknown>;
  await act(async () => { pending = result.current.mutateAsync({ asset: { id: "local:7" }, amount: "1", account: funding as never, canSend: () => live }).catch(e => e); });
  await waitFor(() => expect(sign).toBeDefined()); live = false;
  await act(async () => { sign({ send }); await pending; });
  expect(send).not.toHaveBeenCalled(); expect(toast.onHandleAlert).not.toHaveBeenCalled();
});
it.each(["network", "malformed", "log_failed"])("an uncertain withdrawal response (%s) never offers false success", async kind => {
  account.withdraw.mockImplementationOnce(async (_w, _key, control: any) => {
    control.beforeSign(); control.beforeSend();
    throw new VenueError({ kind: kind as never, endpoint: "POST /v1/withdrawals", message: "unread reply" });
  });
  const { result } = renderHook(() => useWithdraw(), { wrapper });
  let outcome: unknown;
  await act(async () => { outcome = await result.current.mutateAsync({ asset: "local:7", amount: "1" }); });
  expect(outcome).toEqual({ state: "unknown" }); expect(toast.onHandleAlert).not.toHaveBeenCalled();
});
it("keeps a wallet refusal distinct from an uncertain sent withdrawal", async () => {
  account.withdraw.mockImplementationOnce(async (_w, _key, control: any) => { control.beforeSign(); throw new Error("wallet declined"); });
  const { result } = renderHook(() => useWithdraw(), { wrapper });
  await act(async () => { await expect(result.current.mutateAsync({ asset: "local:7", amount: "1" })).rejects.toThrow("wallet declined"); });
});

it("exposes pending reads separately for incoming and outgoing funds", async () => {
  account.deposits.mockResolvedValue([]);
  account.withdrawals.mockReturnValue(new Promise(() => {}));
  const { result } = renderHook(() => useTransactions(), { wrapper });
  await waitFor(() => expect(result.current.isDepositLoading).toBe(false));
  expect(result.current.isWithdrawLoading).toBe(true);
});

it("refreshes an empty deposit list and follows settlement without a trading key", async () => {
  vi.useFakeTimers();
  profile.selectedAddresses.tradeAddress = "";
  const row = { txType: "DEPOSIT", timestamp: new Date(NaN), amount: 5 };
  account.deposits.mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ ...row, status: "PENDING" }])
    .mockResolvedValueOnce([{ ...row, status: "CONFIRMED" }]);
  const view = renderHook(() => useTransactions(), { wrapper });
  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  await advance(5);
  expect(view.result.current.isDepositLoading).toBe(false);
  expect(view.result.current.deposits).toEqual([]);
  await advance(29_990);
  expect(account.deposits).toHaveBeenCalledTimes(1);
  await advance(20);
  expect(view.result.current.deposits.map(row => row.status)).toEqual(["PENDING"]);
  await advance(30_010);
  expect(view.result.current.deposits.map(row => row.status)).toEqual(["CONFIRMED"]);
  expect(account.withdrawals).not.toHaveBeenCalled();
  view.unmount();
  await advance(60_000);
  expect(account.deposits).toHaveBeenCalledTimes(3);
});

it("reports a failed deposit refresh and recovers on the next read", async () => {
  vi.useFakeTimers();
  account.withdrawals.mockResolvedValue([]);
  account.deposits.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValueOnce([{ txType: "DEPOSIT", timestamp: new Date(NaN), amount: 7 }]);
  const { result } = renderHook(() => useTransactions(), { wrapper });
  await act(() => vi.advanceTimersByTimeAsync(30_010));
  expect(result.current.isDepositError).toBe(true);
  expect(result.current.isWithdrawError).toBe(false);
  await act(() => vi.advanceTimersByTimeAsync(30_010));
  expect(result.current.isDepositError).toBe(false);
  expect(result.current.deposits.map(row => row.amount)).toEqual([7]);
});

it.each([
  ["deposits", "deposits", "DEPOSIT"],
  ["withdrawals", "allWithdrawals", "WITHDRAW"],
] as const)("orders dated %s newest first and preserves the source order for ties and unknown dates", async (read, list, txType) => {
  const dates = [new Date(0), undefined, new Date(200), new Date(200), new Date(NaN), new Date(100), null];
  const rows = dates.map((timestamp, stid) => ({ txType, stid, timestamp }));
  account[read].mockResolvedValueOnce(rows);
  const { result } = renderHook(() => useTransactions(), { wrapper });
  await waitFor(() => expect(result.current[list]).toHaveLength(rows.length));
  expect(result.current[list].map(row => row.stid)).toEqual([2, 3, 5, 0, 1, 4, 6]);
  const key = QUERY_KEYS.transactions("5Main", txType);
  const cached = client.getQueryData<{ data: typeof rows }>(key);
  expect(cached?.data.map(row => row.stid)).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

it("records each transfer read when its own response arrives, including an empty response", async () => {
  const clock = vi.spyOn(Date, "now");
  let finishDeposit!: (rows: unknown[]) => void;
  let finishSend!: (rows: unknown[]) => void;
  account.deposits.mockReturnValueOnce(new Promise(resolve => { finishDeposit = resolve; }));
  account.withdrawals.mockReturnValueOnce(new Promise(resolve => { finishSend = resolve; })).mockResolvedValueOnce([]);
  const start = Date.parse("2026-12-09T08:00:00Z");
  try {
    clock.mockReturnValue(start);
    const { result, rerender } = renderHook(() => useTransactions(), { wrapper });
    expect(result.current.depositCheckedAt).toBeUndefined();
    expect(result.current.withdrawCheckedAt).toBeUndefined();
    clock.mockReturnValue(start + 1000);
    await act(async () => finishSend([]));
    await waitFor(() => expect(result.current.isWithdrawLoading).toBe(false));
    expect(result.current.withdrawCheckedAt).toBe(start + 1000);
    expect(result.current.depositCheckedAt).toBeUndefined();
    clock.mockReturnValue(start + 2000);
    await act(async () => finishDeposit([]));
    await waitFor(() => expect(result.current.isDepositLoading).toBe(false));
    expect(result.current.depositCheckedAt).toBe(start + 2000);
    expect(result.current.withdrawCheckedAt).toBe(start + 1000);
    clock.mockReturnValue(start + 3000);
    await act(async () => { await client.refetchQueries({ queryKey: QUERY_KEYS.transactions("5Main", "WITHDRAW") }); });
    await waitFor(() => expect(result.current.withdrawCheckedAt).toBe(start + 3000));
    expect(result.current.depositCheckedAt).toBe(start + 2000);
    profile.selectedAddresses = { mainAddress: "5Other", tradeAddress: "" };
    account.deposits.mockReturnValueOnce(new Promise(() => {}));
    rerender();
    expect(result.current.depositCheckedAt).toBeUndefined();
    expect(result.current.withdrawCheckedAt).toBeUndefined();
  } finally { clock.mockRestore(); }
});

it("never signs a manual collection that has no reviewed fee", async () => {
  account.withdrawals.mockResolvedValue([{ snapshot_id: 2, index: 0, status: "READY: slow lane" }]);
  const { result } = renderHook(() => useWithdrawsProvider(), {
    wrapper: ({ children }) => <QueryClientProvider client={client}><WithdrawsProvider>{children}</WithdrawsProvider></QueryClientProvider>,
  });
  await act(async () => result.current.onFetchClaimWithdraw({ selectedWallet: funding as never, sid: 2 }));
  expect(sent).toEqual([]);
  expect(account.claim).not.toHaveBeenCalled();
});

it("returns an unavailable fee when the collection provider is missing", async () => {
  const { result } = renderHook(() => useWithdrawsProvider());
  await expect(result.current.onQuoteClaimFee({ main: funding.address, sid: 1, leaves: [] })).rejects.toThrow();
});
