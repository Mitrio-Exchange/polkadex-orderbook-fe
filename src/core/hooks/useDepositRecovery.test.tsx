import { DepositNodeChoice } from "@/components/wallet/DepositNodeChoice";
import userEvent from "@testing-library/user-event";
import { act, render, screen, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useDepositRecovery } from "./useDepositRecovery";
import { DEPOSIT_RECOVERY_EVENT } from "@/lib/wallet/depositRecovery";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
const mock = vi.hoisted(() => ({ read: vi.fn(), check: vi.fn(), acknowledge: vi.fn(), restore: vi.fn(), exportFile: vi.fn(), previewFile: vi.fn(),
  node: vi.fn(), nodeCheck: vi.fn(), close: vi.fn() }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "chain", venueId: 0, pallet: "VenueSettlement" } } }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ depositRecovery: () => mock, depositNode: mock.node }) }));
const saved = { hash: "hash", main: "wallet-a", beforeBlock: "1000", outcome: { state: "unknown" },
  history: { floorBlock: "1000", headBlock: "1100", nextBlock: "1084" } };
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
beforeEach(() => { client = new QueryClient(); mock.read.mockReset().mockReturnValue(saved); mock.check.mockReset(); mock.acknowledge.mockReset();
  mock.restore.mockReset(); mock.exportFile.mockReset(); mock.previewFile.mockReset();
  mock.nodeCheck.mockReset(); mock.close.mockReset().mockResolvedValue(undefined);
  mock.node.mockReset().mockReturnValue({ check: mock.nodeCheck, close: mock.close }); });
afterEach(() => client.clear());
it("restores the saved result without sending or starting a search on mount", async () => {
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  expect(mock.check).not.toHaveBeenCalled();
});
it("responds to both another tab's storage event and this tab's save", async () => {
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  mock.read.mockReturnValue(null); act(() => window.dispatchEvent(new Event("storage")));
  await waitFor(() => expect(result.current.attempt).toBeNull());
  mock.read.mockReturnValue(saved); act(() => window.dispatchEvent(new Event(DEPOSIT_RECOVERY_EVENT)));
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
});
it("does not expose an unreadable record as an empty usable deposit form", async () => {
  mock.read.mockImplementation(() => { throw Error("blocked"); });
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(result.current.attempt).toBeNull();
});
it("deduplicates search clicks, stops on wallet change and ignores old callbacks", async () => {
  let finish!: (v: unknown) => void; mock.check.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { result, rerender } = renderHook(({ main }) => useDepositRecovery(main), { wrapper, initialProps: { main: "wallet-a" } });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  const oldCheck = result.current.check;
  let first!: Promise<void>; let second!: Promise<void>;
  await act(async () => { first = oldCheck("hash"); second = oldCheck("hash"); });
  expect(mock.check).toHaveBeenCalledOnce(); const signal = mock.check.mock.calls[0][1] as AbortSignal;
  mock.read.mockReturnValue(null); rerender({ main: "wallet-b" });
  expect(signal.aborted).toBe(true);
  await act(async () => { finish(saved); await first; await second; await oldCheck("hash"); });
  expect(result.current.attempt).toBeNull(); expect(mock.check).toHaveBeenCalledOnce();
});
it("keeps a stopped page and its cursor, and can resume with another explicit check", async () => {
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  mock.check.mockImplementationOnce(async (_hash, signal: AbortSignal) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))));
  let pending!: Promise<void>; await act(async () => { pending = result.current.check("hash"); });
  await act(async () => { result.current.stop(); await pending; });
  expect(result.current.stopped).toBe(true); expect(result.current.attempt).toEqual(saved);
  mock.check.mockResolvedValue({ ...saved, history: { ...saved.history, nextBlock: "1000" } });
  await act(async () => { await result.current.check("hash"); });
  expect(result.current.stopped).toBe(false); expect(mock.check).toHaveBeenCalledTimes(2);
});
it("searches up to sixteen pages per click and preserves the cursor for a later click", async () => {
  let next = 1000;
  const attempt = { ...saved, beforeBlock: "0", history: { floorBlock: "0", headBlock: "1000", nextBlock: String(next) } };
  mock.read.mockReturnValue(attempt);
  mock.check.mockImplementation(async () => {
    next -= 16; const found = { ...attempt, history: { ...attempt.history, nextBlock: String(next) } };
    mock.read.mockReturnValue(found); return found;
  });
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt).toEqual(attempt));
  await act(async () => { await result.current.check("hash"); });
  expect(mock.check).toHaveBeenCalledTimes(16); expect(result.current.attempt?.history?.nextBlock).toBe("744");
  await act(async () => { await result.current.check("hash"); });
  expect(mock.check).toHaveBeenCalledTimes(32); expect(result.current.attempt?.history?.nextBlock).toBe("488");
});
it("imports on explicit action without scanning, and aborts imports when the wallet changes", async () => {
  mock.read.mockReturnValue(null);
  mock.restore.mockImplementationOnce(async () => { mock.read.mockReturnValue(saved); return saved; });
  const { result, rerender } = renderHook(({ main }) => useDepositRecovery(main), { wrapper, initialProps: { main: "wallet-a" } });
  await waitFor(() => expect(result.current.loading).toBe(false));
  const stale = result.current.restore;
  await act(async () => { await result.current.restore("file"); });
  expect(result.current.attempt).toEqual(saved); expect(mock.check).not.toHaveBeenCalled();
  mock.read.mockReturnValue(null); act(() => window.dispatchEvent(new Event("storage")));
  await waitFor(() => expect(result.current.attempt).toBeNull());
  let finish!: () => void;
  mock.restore.mockImplementationOnce((_text, signal: AbortSignal) => new Promise((resolve, reject) => {
    finish = () => signal.aborted ? reject(signal.reason) : resolve(saved);
  }));
  let pending!: Promise<unknown>;
  await act(async () => { pending = result.current.restore("file").catch(e => e); });
  const signal = mock.restore.mock.calls[1][1] as AbortSignal;
  rerender({ main: "wallet-b" }); expect(signal.aborted).toBe(true);
  await act(async () => { finish(); await pending; });
  expect(result.current.attempt).toBeNull();
  await expect(stale("file")).rejects.toThrow(); expect(mock.restore).toHaveBeenCalledTimes(2);
});
it("rejects duplicate import clicks and exposes failed saves for the caller", async () => {
  mock.read.mockReturnValue(null); mock.restore.mockReset();
  let reject!: (e: Error) => void; mock.restore.mockReturnValue(new Promise((_resolve, fail) => { reject = fail; }));
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false));
  let first!: Promise<unknown>;
  await act(async () => { first = result.current.restore("file").catch(e => e); });
  await expect(result.current.restore("file")).rejects.toThrow();
  await act(async () => { reject(Error("storage failed")); expect(await first).toBeInstanceOf(Error); });
  expect(result.current.busy).toBe(false); expect(mock.restore).toHaveBeenCalledOnce();
});
it("uses one chosen node across bounded pages and uses the default only on its own button", async () => {
  let next = 1084;
  mock.nodeCheck.mockImplementation(async () => {
    next -= 16; const a = { ...saved, history: { ...saved.history, nextBlock: String(Math.max(1000, next)) } };
    mock.read.mockReturnValue(a); return a;
  });
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt).toEqual(saved)); expect(mock.node).not.toHaveBeenCalled();
  await act(async () => { await result.current.checkAtNode("hash", "wss://archive.test/private?key=secret"); });
  expect(mock.node).toHaveBeenCalledOnce(); expect(mock.nodeCheck).toHaveBeenCalledTimes(6); expect(mock.close).toHaveBeenCalledOnce();
  expect(result.current.nodeHost).toBe("archive.test"); expect(mock.check).not.toHaveBeenCalled();
  mock.check.mockResolvedValue(mock.read());
  await act(async () => { await result.current.check("hash"); });
  expect(mock.check).toHaveBeenCalledOnce(); expect(result.current.nodeHost).toBeNull(); expect(mock.node).toHaveBeenCalledOnce();
});
it("reports invalid URLs and node errors without fallback or exposing secrets", async () => {
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  await act(async () => { await result.current.checkAtNode("hash", "http://bad.test"); });
  expect(result.current.error).toBe(T.nodeUrl); expect(mock.node).not.toHaveBeenCalled();
  mock.nodeCheck.mockRejectedValueOnce(Error("secret"));
  await act(async () => { await result.current.checkAtNode("hash", "wss://node.test/private?key=secret"); });
  expect(result.current.error).toBe(T.nodeFailed); expect(mock.close).toHaveBeenCalledOnce(); expect(mock.check).not.toHaveBeenCalled();
});
it.each(["stop", "wallet", "unmount"])("closes the custom connection on %s and ignores stale actions", async reason => {
  const { result, rerender, unmount } = renderHook(({ main }) => useDepositRecovery(main), { wrapper, initialProps: { main: "wallet-a" } });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  mock.node.mockImplementation((_main, _url, signal: AbortSignal) => ({ close: mock.close,
    check: () => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))) }));
  const old = result.current.checkAtNode; let pending!: Promise<void>;
  await act(async () => { pending = old("hash", "wss://node.test"); });
  if (reason === "stop") act(() => result.current.stop());
  else if (reason === "wallet") { mock.read.mockReturnValue(null); rerender({ main: "wallet-b" }); }
  else unmount();
  await act(async () => { await pending; });
  expect(mock.close).toHaveBeenCalledOnce(); expect(mock.check).not.toHaveBeenCalled();
  if (reason === "stop") expect(result.current.stopped).toBe(true);
  else { await act(async () => { await old("hash", "wss://node.test"); }); expect(mock.node).toHaveBeenCalledOnce(); }
});
it("keeps a known result when closing fails and clears old source labels for a new request", async () => {
  const known = { ...saved, outcome: { state: "finalized", hash: "hash" } };
  mock.nodeCheck.mockImplementation(async () => { mock.read.mockReturnValue(known); return known; });
  mock.close.mockRejectedValueOnce(Error("secret"));
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  await act(async () => { await result.current.checkAtNode("hash", "wss://archive.test"); });
  expect(result.current.attempt).toEqual(known); expect(result.current.closeError).toBe(T.nodeClose); expect(result.current.busy).toBe(false);
  mock.read.mockReturnValue({ ...saved, hash: "next-hash" }); act(() => window.dispatchEvent(new Event("storage")));
  await waitFor(() => expect(result.current.attempt?.hash).toBe("next-hash"));
  expect(result.current.nodeHost).toBeNull(); expect(result.current.closeError).toBe("");
});

it("submits a corrected link by keyboard for the same saved transfer only", async () => {
  function Panel() {
    const recovery = useDepositRecovery(saved.main);
    return recovery.attempt && <DepositNodeChoice recovery={recovery} hash={recovery.attempt.hash} />;
  }
  mock.nodeCheck.mockResolvedValue({ ...saved, history: undefined });
  render(<Panel />, { wrapper });
  await userEvent.click(await screen.findByText(T.nodeTitle));
  const input = screen.getByLabelText(T.nodeLabel);
  await userEvent.type(input, "ws://archive.test{Enter}");
  expect(input).toHaveAccessibleDescription(expect.stringContaining(T.nodeUrl));
  expect(mock.node).not.toHaveBeenCalled();
  await userEvent.clear(input);
  await userEvent.type(input, "wss://ARCHIVE.test:443/path{Enter}");
  await waitFor(() => expect(mock.close).toHaveBeenCalledOnce());
  expect(mock.node).toHaveBeenCalledWith(saved.main, "wss://archive.test/path", expect.any(AbortSignal));
  expect(mock.nodeCheck).toHaveBeenCalledWith(saved.hash);
  expect(mock.nodeCheck).toHaveBeenCalledOnce();
  expect(mock.check).not.toHaveBeenCalled();
});

it.each([new Error("private diagnostic"), "internal", new Error(T.storageAfter), new Error(T.otherTab + " secret")])(
  "gives safe saved result guidance for an acknowledgement failure %s", async failure => {
    mock.read.mockReturnValue({ ...saved, outcome: { state: "failed", hash: saved.hash } });
    mock.acknowledge.mockRejectedValueOnce(failure);
    const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
    await waitFor(() => expect(result.current.attempt?.hash).toBe(saved.hash));
    await act(async () => { await result.current.acknowledge(saved.hash); });
    expect(result.current.error).toMatch(/could not.*saved result/i);
    expect(result.current.error).toMatch(/try again/i);
    expect(result.current.error).not.toMatch(/private|diagnostic|secret/);
    expect(result.current.busy).toBe(false);
  },
);

it.each([T.otherTab, T.noLocks, T.readFailed, T.blocked])("retains the specific recovery remedy %s", async message => {
  mock.read.mockReturnValue({ ...saved, outcome: { state: "failed", hash: saved.hash } });
  mock.acknowledge.mockRejectedValueOnce(new Error(message));
  const { result } = renderHook(() => useDepositRecovery("wallet-a"), { wrapper });
  await waitFor(() => expect(result.current.attempt?.hash).toBe(saved.hash));
  await act(async () => { await result.current.acknowledge(saved.hash); });
  expect(result.current.error).toBe(message);
});

it("does not revive a dismissal error or an obsolete Done callback after switching back", async () => {
  mock.read.mockReturnValue({ ...saved, outcome: { state: "failed", hash: saved.hash } });
  mock.acknowledge.mockRejectedValueOnce(new Error(T.otherTab));
  const { result, rerender } = renderHook((main: string) => useDepositRecovery(main), { wrapper, initialProps: "wallet-a" });
  await waitFor(() => expect(result.current.attempt?.hash).toBe(saved.hash));
  const oldDone = result.current.acknowledge;
  await act(async () => { await oldDone(saved.hash); });
  expect(result.current.error).toBe(T.otherTab);
  rerender("wallet-b");
  rerender("wallet-a");
  await waitFor(() => expect(result.current.attempt?.hash).toBe(saved.hash));
  expect(result.current.error).toBe("");
  await act(async () => { await oldDone(saved.hash); });
  expect(mock.acknowledge).toHaveBeenCalledOnce();
});

it("drops old busy state when returning to a wallet with an unfinished dismissal", async () => {
  mock.acknowledge.mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook((main: string) => useDepositRecovery(main), { wrapper, initialProps: "wallet-a" });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  act(() => { void result.current.acknowledge(saved.hash); });
  expect(result.current.busy).toBe(true);
  rerender("wallet-b");
  rerender("wallet-a");
  expect(result.current.busy).toBe(false);
});

it("ignores a previous dismissal completing during a newer wallet visit", async () => {
  let finish!: () => void;
  mock.acknowledge.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }))
    .mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook((main: string) => useDepositRecovery(main), { wrapper, initialProps: "wallet-a" });
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  let first!: Promise<void>;
  act(() => { first = result.current.acknowledge(saved.hash); });
  rerender("wallet-b");
  rerender("wallet-a");
  await waitFor(() => expect(result.current.attempt).toEqual(saved));
  act(() => { void result.current.acknowledge(saved.hash); });
  await act(async () => { finish(); await first; });
  expect(mock.acknowledge).toHaveBeenCalledTimes(2);
  expect(result.current.busy).toBe(true);
});

it("hands focus to the correct check when two server forms are mounted", async () => {
  const first = vi.fn();
  const second = vi.fn();
  function Panel() {
    const recovery = useDepositRecovery(saved.main);
    return recovery.attempt && <>
      <DepositNodeChoice recovery={recovery} hash={saved.hash} onCheckFocus={first} />
      <DepositNodeChoice recovery={recovery} hash={saved.hash} onCheckFocus={second} />
    </>;
  }
  mock.nodeCheck.mockResolvedValue({ ...saved, history: undefined });
  render(<Panel />, { wrapper });
  for (const summary of await screen.findAllByText(T.nodeTitle)) await userEvent.click(summary);
  await userEvent.type(screen.getAllByLabelText(T.nodeLabel)[1], "wss://archive.test{Enter}");
  await waitFor(() => expect(mock.close).toHaveBeenCalledOnce());
  expect(screen.getAllByRole("button", { name: T.nodeCheck })[1]).toHaveFocus();
  expect(second).toHaveBeenCalledWith(true);
  expect(first).not.toHaveBeenCalled();
  expect(mock.nodeCheck).toHaveBeenCalledOnce();
});
