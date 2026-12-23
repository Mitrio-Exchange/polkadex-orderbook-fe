import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { RECOVERY_PRIVACY } from "@/copy/recoveryPrivacy";
import { DEVICE_REMOVAL_EVENT, type RemovalAttempt } from "@/lib/account/deviceRemoval";
import { DeviceRemovalStatus } from "@/components/account/DeviceRemovalStatus";
import { useDeviceRemovalRecovery } from "./useDeviceRemovalRecovery";
import { useRemoveProxyAccount } from "./useRemoveProxyAcccount";
import type { RemovalFeeQuote } from "@/lib/account/removalFee";
import { REMOVAL_SEARCH_PAGES } from "@/lib/account/removalHistory";
import { VenueError } from "@/venue/errors";

const { state } = vi.hoisted(() => ({ state: {
  main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`, attempts: new Map<string, RemovalAttempt>(),
  readError: false, check: vi.fn(), start: vi.fn(), forget: vi.fn(), reset: vi.fn(),
  nodeOpen: vi.fn(), nodeCheck: vi.fn(), nodeClose: vi.fn(),
} }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ forget: state.forget,
  removalNode: (main: string, url: string, signal: AbortSignal) => {
    state.nodeOpen(main, url, signal);
    return { check: async (hash: string) => {
      const next = await state.nodeCheck(main, hash, signal); signal.throwIfAborted(); state.attempts.set(main, next); return next;
    }, close: state.nodeClose };
  },
  deviceRemoval: (main: string) => ({
    read: () => { if (state.readError) throw new Error("corrupt"); return state.attempts.get(main) ?? null; },
    start: (proxy: string, wallet: unknown, review: RemovalFeeQuote) => state.start(main, proxy, wallet, review),
    check: async (hash: string, signal?: AbortSignal) => {
      const next = await state.check(main, hash, signal); signal?.throwIfAborted(); state.attempts.set(main, next); return next;
    },
    acknowledge: async () => { state.attempts.delete(main); },
  }),
}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({
  selectedAddresses: { mainAddress: state.main, tradeAddress: state.proxy }, onUserResetTradingAddress: state.reset,
}) }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
const pending = (): RemovalAttempt => ({ version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`, createdAt: 1, state: "pending", beforeBlock: "1000", observedBlock: null });
const searching = (nextBlock = "1184"): RemovalAttempt => ({ ...pending(), history: {
  floorBlock: "1000", headBlock: "1200", headHash: `0x${"ab".repeat(32)}`, nextBlock, nextHash: `0x${"cd".repeat(32)}`,
} });
const review = (): RemovalFeeQuote => ({ main: state.main, proxy: state.proxy, genesisHash: `0x${"33".repeat(32)}`,
  venueId: 0, fee: "1", symbol: "UNIT", decimals: 12, callHex: "0x0102", specVersion: "1", transactionVersion: "1", tokenSource: "settings", quotedAt: Date.now() });
function Panel() { const recovery = useDeviceRemovalRecovery(state.main); return <DeviceRemovalStatus recovery={recovery} />; }
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
beforeEach(() => {
  vi.clearAllMocks(); state.main = `0x${"11".repeat(32)}`; state.readError = false; state.attempts.clear();
  state.check.mockImplementation(async (main) => state.attempts.get(main));
  state.nodeCheck.mockReset().mockImplementation(async (main) => state.attempts.get(main));
  state.nodeClose.mockReset().mockResolvedValue(undefined);
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});
describe("recovery node access", () => {
  async function begin() {
    state.attempts.set(state.main, pending());
    render(<Panel />, { wrapper });
    const summary = await screen.findByText(T.nodeTitle);
    await userEvent.click(summary);
    return {
      summary, input: screen.getByLabelText(T.nodeLabel),
      check: screen.getByRole("button", { name: T.nodeCheck }),
    };
  }

  it("gives the disclosure, node link and check action touch targets", async () => {
    const { summary, input, check } = await begin();
    for (const control of [summary, input, check]) expect(control).toHaveClass("min-h-[44px]");
  });

  it("keeps each recovery node field and check description local to its panel", async () => {
    state.attempts.set(state.main, pending());
    render(<><Panel /><Panel /></>, { wrapper });
    for (const summary of await screen.findAllByText(T.nodeTitle)) await userEvent.click(summary);
    const inputs = screen.getAllByLabelText(T.nodeLabel);
    expect(inputs).toHaveLength(2);
    expect(inputs[0].id).not.toBe(inputs[1].id);
    const actions = screen.getAllByRole("button", { name: T.nodeCheck });
    expect(actions).toHaveLength(2);
    for (const action of actions) {
      const ids = action.getAttribute("aria-describedby")!.split(" ");
      expect(ids).toHaveLength(3);
      for (const id of ids) expect(action.closest("form")).toContainElement(document.getElementById(id));
    }
  });

  it("describes trust and scope on the check action before contacting a node", async () => {
    const { check } = await begin();
    expect(check).toHaveAccessibleDescription(expect.stringContaining(T.nodeTrust));
    expect(check).toHaveAccessibleDescription(expect.stringContaining(T.nodeScope));
    expect(check).toHaveAccessibleDescription(expect.stringContaining(T.nodeUnverified));
    expect(state.nodeOpen).not.toHaveBeenCalled();
  });

  it("exposes the error when focus arrives, including a repeated submission", async () => {
    const { input, check } = await begin();
    await userEvent.type(input, "ws://archive.test");
    const states: (string | null)[] = [];
    input.addEventListener("focus", () => states.push(input.getAttribute("aria-invalid")));
    for (let attempt = 0; attempt < 2; attempt++) {
      check.focus();
      await userEvent.keyboard("{Enter}");
    }
    expect(states).toEqual(["true", "true"]);
    await userEvent.clear(input);
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).toHaveAccessibleDescription(`${RECOVERY_PRIVACY.reports} ${RECOVERY_PRIVACY.node}`);
  });

  it("returns to the invalid link after keyboard submission from the check button", async () => {
    const { input, check } = await begin();
    await userEvent.type(input, "ws://archive.test");
    check.focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByText(T.nodeUrl);
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription(/wss:\/\/.*backslash.*#/i);
    expect(input).toHaveAccessibleDescription(expect.stringContaining(T.nodeUrl));
    expect(state.nodeOpen).not.toHaveBeenCalled();
    expect(state.check).not.toHaveBeenCalled();
  });
});

describe("saved removal feedback", () => {
  it.each([
    new VenueError({ kind: "network", message: "private endpoint details" }),
    new VenueError({ kind: "network", reason: "removal_history", message: "private history details" }),
    new VenueError({ kind: "network", message: T.confirmed }),
  ])("keeps unknown lookup errors out of the status and retry description (%#)", async cause => {
    state.attempts.set(state.main, pending());
    state.check.mockRejectedValueOnce(cause);
    render(<Panel />, { wrapper });
    const check = await screen.findByRole("button", { name: T.check });
    await userEvent.click(check);
    expect(await screen.findByRole("alert")).toHaveTextContent(T.checkFailed);
    expect(check).toHaveAccessibleDescription(expect.stringContaining(T.checkFailed));
    expect(screen.getByText(T.pending)).toBeVisible();
    expect(screen.queryByText(cause.message)).toBeNull();
    expect(state.start).not.toHaveBeenCalled();
  });

  it.each([
    ["config", "removal_node_identity", T.nodeNetwork, T.nodeNetwork],
    ["invalid", "removal_receipt_mismatch", T.receiptMismatch, T.receiptMismatch],
    ["network", "removal_history", T.historyFailed, T.historyFailed],
    ["network", "removal_receipt_mismatch", T.receiptMismatch, T.checkFailed],
    ["invalid", "removal_history", T.historyFailed, T.checkFailed],
    ["network", "unrelated", T.historyFailed, T.checkFailed],
    ["network", "unrelated", T.nodeTimeout, T.checkFailed],
  ] as const)("checks the kind, reason and wording of a lookup remedy (%#)", async (kind, reason, message, expected) => {
    state.attempts.set(state.main, pending());
    state.check.mockRejectedValueOnce(new VenueError({ kind, reason, message }));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    expect(screen.getByText(T.pending)).toBeVisible();
    expect(state.start).not.toHaveBeenCalled();
  });

  it("keeps a chosen node timeout distinct from a general connection failure", async () => {
    state.attempts.set(state.main, pending());
    state.nodeCheck.mockRejectedValueOnce(new VenueError({ kind: "network", message: T.nodeTimeout }));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.nodeTimeout);
    expect(state.check).not.toHaveBeenCalled();
  });

  it("keeps both the receipt mismatch and the cleanup warning when a chosen node fails twice", async () => {
    state.attempts.set(state.main, pending());
    state.nodeCheck.mockRejectedValueOnce(new VenueError({ kind: "invalid", reason: "removal_receipt_mismatch", message: T.receiptMismatch }));
    state.nodeClose.mockRejectedValueOnce(new Error("private cleanup detail"));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    const warning = await screen.findByRole("alert");
    await waitFor(() => expect(warning).toHaveTextContent(T.receiptMismatch));
    expect(warning).toHaveTextContent(T.nodeClose);
    expect(warning).not.toHaveTextContent("private cleanup detail");
    expect(screen.getByText(T.pending)).toBeVisible();
    expect(state.start).not.toHaveBeenCalled();
  });

  it("gives a chosen node remedy without repeating a private path or switching nodes", async () => {
    state.attempts.set(state.main, pending());
    state.nodeCheck.mockRejectedValueOnce(new VenueError({ kind: "network", message: "archive.test/path?token=private" }));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test/path?token=private");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.nodeFailed);
    expect(screen.queryByText(/token=private/)).toBeNull();
    expect(screen.getByText(T.pending)).toBeVisible();
    expect(state.check).not.toHaveBeenCalled();
    expect(state.start).not.toHaveBeenCalled();
  });
});

describe("saved removal access", () => {
  it("describes the status check with its current outcome and target key", async () => {
    state.attempts.set(state.main, pending());
    render(<Panel />, { wrapper });
    const check = await screen.findByRole("button", { name: T.check });
    expect(check).toHaveAccessibleDescription(expect.stringContaining(T.pending));
    expect(check).toHaveAccessibleDescription(expect.stringContaining(state.proxy));
    expect(state.check).not.toHaveBeenCalled();
  });

  it("makes network details and the status action large enough for touch", async () => {
    state.attempts.set(state.main, pending());
    render(<Panel />, { wrapper });
    const check = await screen.findByRole("button", { name: T.check });
    expect(screen.getByText(T.details)).toHaveClass("min-h-[44px]");
    expect(check).toHaveClass("min-h-[44px]");
  });

  it("describes a storage retry and provides a touch target", async () => {
    state.readError = true;
    render(<Panel />, { wrapper });
    const retry = await screen.findByRole("button", { name: T.retry });
    expect(retry).toHaveAccessibleDescription(T.readFailed);
    expect(retry).toHaveClass("min-h-[44px]");
  });

  it("does not attach the previous error to a replacement request for the same wallet", async () => {
    state.attempts.set(state.main, pending());
    state.check.mockRejectedValueOnce(new Error("offline"));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    await screen.findByText(T.checkFailed);
    const replacement = { ...pending(), hash: "0x" + "34".repeat(32), proxy: "0x" + "56".repeat(32) };
    state.attempts.set(state.main, replacement);
    act(() => { window.dispatchEvent(new Event("storage")); });
    await screen.findByText(replacement.proxy);
    expect(screen.queryByText(T.checkFailed)).toBeNull();
    expect(screen.getByRole("button", { name: T.check })).toHaveAccessibleDescription(expect.stringContaining(replacement.proxy));
  });

  it("does not attribute a previous node to a new saved request", async () => {
    state.attempts.set(state.main, pending());
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    await waitFor(() => expect(state.nodeClose).toHaveBeenCalledOnce());
    await screen.findByText("archive.test");
    state.attempts.set(state.main, { ...pending(), hash: "0x" + "34".repeat(32), proxy: "0x" + "56".repeat(32) });
    act(() => { window.dispatchEvent(new Event("storage")); });
    await screen.findByText("0x" + "56".repeat(32));
    expect(screen.queryByText("archive.test")).toBeNull();
  });

  it("keeps focus on network details when a delayed lookup fails", async () => {
    let fail!: (reason: Error) => void;
    state.check.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    state.attempts.set(state.main, pending());
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    const stop = await screen.findByRole("button", { name: T.historyStop });
    const details = screen.getByText(T.details);
    details.focus();
    await act(async () => fail(new Error("offline")));
    await screen.findByText(T.checkFailed);
    expect(details).toHaveFocus();
    expect(stop).toHaveClass("min-h-[44px]");
  });

  it("focuses the warning again on an immediate failed retry", async () => {
    state.attempts.set(state.main, pending());
    state.check.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    render(<Panel />, { wrapper });
    const check = await screen.findByRole("button", { name: T.check });
    await userEvent.click(check);
    expect(await screen.findByRole("alert")).toHaveFocus();
    await userEvent.click(check);
    await waitFor(() => expect(state.check).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
  });

  it("does not reuse focus from a successful check for an unrelated node failure", async () => {
    state.attempts.set(state.main, pending());
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    await waitFor(() => expect(state.check).toHaveBeenCalledOnce());
    await userEvent.click(screen.getByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    let fail!: (reason: Error) => void;
    state.nodeCheck.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    const node = screen.getByRole("button", { name: T.nodeCheck });
    await userEvent.click(node);
    await waitFor(() => expect(node).toBeDisabled());
    const details = screen.getByText(T.details);
    details.focus();
    details.blur();
    expect(document.body).toHaveFocus();
    await act(async () => fail(new Error("offline")));
    expect(await screen.findByRole("alert")).not.toHaveFocus();
  });

  it("focuses a failed keyboard lookup and describes the retry without resubmitting", async () => {
    state.attempts.set(state.main, pending());
    state.check.mockRejectedValueOnce(new Error("offline"));
    render(<Panel />, { wrapper });
    const check = await screen.findByRole("button", { name: T.check });
    check.focus();
    await userEvent.keyboard("{Enter}");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveFocus();
    expect(check).toHaveAccessibleDescription(expect.stringContaining(T.checkFailed));
    expect(state.check).toHaveBeenCalledOnce();
    expect(state.start).not.toHaveBeenCalled();
  });
});

describe("removal recovery with real hooks and rendered status", () => {
  it("uses a chosen node only after explicit action and closes it after all search pages", async () => {
    state.attempts.set(state.main, searching());
    state.nodeCheck.mockResolvedValueOnce(searching("1168")).mockResolvedValueOnce(searching("1000"));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle));
    expect(screen.getByText(T.nodeDefault)).toHaveTextContent(T.check);
    expect(screen.getByText(T.nodeDefault)).toHaveTextContent(T.historyContinue);
    expect(screen.getByLabelText(T.nodeLabel)).toHaveAccessibleName(/server link/i);
    expect(screen.getByLabelText(T.nodeLabel)).toHaveAccessibleDescription(/hides.*link.*error reports.*server.*connection/i);
    expect(screen.getByRole("button", { name: T.nodeCheck })).toHaveAccessibleDescription(/trust.*wrong answers/i);
    for (const notice of Object.values(RECOVERY_PRIVACY)) expect(screen.getByText(notice)).toBeVisible();
    expect(screen.getByLabelText(T.nodeLabel)).toHaveAccessibleDescription(`${RECOVERY_PRIVACY.reports} ${RECOVERY_PRIVACY.node}`);
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test/path?token=private");
    expect(state.nodeOpen).not.toHaveBeenCalled(); expect(state.check).not.toHaveBeenCalled();
    expect(screen.getByText(T.nodeTrust)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    expect(await screen.findByText(T.historyComplete)).toBeInTheDocument();
    expect(state.nodeCheck).toHaveBeenCalledTimes(2); expect(state.nodeOpen).toHaveBeenCalledTimes(1);
    expect(state.nodeOpen).toHaveBeenCalledWith(state.main, "wss://archive.test/path?token=private", expect.any(AbortSignal));
    expect(state.nodeClose).toHaveBeenCalledTimes(1); expect(state.check).not.toHaveBeenCalled();
    expect(screen.getByText("archive.test")).toBeInTheDocument(); expect(state.start).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(state.check).toHaveBeenCalledTimes(1); expect(screen.queryByText("archive.test")).not.toBeInTheDocument();
  });
  it("refuses an insecure or credentialed node link before connecting", async () => {
    state.attempts.set(state.main, pending()); render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "ws://node.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    expect(await screen.findByText(T.nodeUrl)).toBeInTheDocument();
    expect(state.nodeOpen).not.toHaveBeenCalled(); expect(state.check).not.toHaveBeenCalled();
  });
  it("keeps the saved request after a chosen node fails without silently using the default", async () => {
    state.attempts.set(state.main, pending()); state.nodeCheck.mockRejectedValueOnce(new VenueError({ kind: "network", message: T.nodeFailed }));
    render(<Panel />, { wrapper }); await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    expect(await screen.findByText(T.nodeFailed)).toBeInTheDocument();
    expect(screen.getByText(T.pending)).toBeInTheDocument(); expect(state.nodeClose).toHaveBeenCalledTimes(1);
    expect(state.check).not.toHaveBeenCalled(); expect(state.start).not.toHaveBeenCalled();
  });
  it("stops and closes a chosen-node search without saving its late reply", async () => {
    state.attempts.set(state.main, pending());
    state.nodeCheck.mockImplementationOnce((_main, _hash, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    render(<Panel />, { wrapper }); await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    expect(screen.getByLabelText(T.nodeLabel)).toBeDisabled();
    await userEvent.click(await screen.findByRole("button", { name: T.historyStop }));
    expect(await screen.findByText(T.historyStopped)).toBeInTheDocument();
    expect(state.nodeClose).toHaveBeenCalledTimes(1); expect(state.attempts.get(state.main)).toEqual(pending());
  });
  it("forgets the typed node on wallet change and never connects on reload", async () => {
    state.attempts.set(state.main, pending()); const view = render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    state.main = `0x${"44".repeat(32)}`; state.attempts.set(state.main, pending()); view.rerender(<Panel />);
    await userEvent.click(await screen.findByText(T.nodeTitle));
    expect(screen.getByLabelText(T.nodeLabel)).toHaveValue("");
    view.unmount(); render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByText(T.nodeTitle)); expect(screen.getByLabelText(T.nodeLabel)).toHaveValue("");
    expect(state.nodeOpen).not.toHaveBeenCalled();
  });
  it("closes an active chosen-node connection on leaving the page", async () => {
    state.attempts.set(state.main, pending());
    state.nodeCheck.mockImplementationOnce((_main, _hash, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    const view = render(<Panel />, { wrapper }); await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    await waitFor(() => expect(state.nodeCheck).toHaveBeenCalled()); view.unmount();
    await waitFor(() => expect(state.nodeClose).toHaveBeenCalledTimes(1));
    expect(state.reset).not.toHaveBeenCalled(); expect(state.attempts.get(state.main)).toEqual(pending());
  });
  it("keeps a proven removal complete and clears the selected key even if closing its node fails", async () => {
    state.attempts.set(state.main, pending());
    state.nodeCheck.mockResolvedValueOnce({ ...pending(), state: "confirmed", observedBlock: "1001" });
    state.nodeClose.mockRejectedValueOnce(new VenueError({ kind: "network", message: T.nodeClose }));
    render(<Panel />, { wrapper }); await userEvent.click(await screen.findByText(T.nodeTitle));
    await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
    await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
    expect(await screen.findByText(T.confirmed)).toBeInTheDocument();
    expect(await screen.findByText(T.nodeClose)).toBeInTheDocument();
    expect(state.reset).toHaveBeenCalledTimes(1); expect(state.forget).toHaveBeenCalledWith(state.proxy);
  });
  it("resumes saved pages only on request and keeps a fully scanned range unknown", async () => {
    state.attempts.set(state.main, searching());
    state.check.mockResolvedValueOnce(searching("1168")).mockResolvedValueOnce(searching("1000"));
    const view = render(<Panel />, { wrapper });
    expect(await screen.findByText(T.historyProgress("16", "200"))).toBeInTheDocument();
    expect(screen.getByText(T.historyRange("1,001", "1,200"))).toBeInTheDocument();
    expect(state.check).not.toHaveBeenCalled();
    view.unmount(); render(<Panel />, { wrapper });
    expect(await screen.findByText(T.historyProgress("16", "200"))).toBeInTheDocument();
    expect(state.check).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.historyContinue }));
    expect(await screen.findByText(T.historyComplete)).toBeInTheDocument();
    expect(screen.getByText(T.pending)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
    expect(state.check).toHaveBeenCalledTimes(2); expect(state.start).not.toHaveBeenCalled();
  });
  it("does not show an inverted range when no newer history exists", async () => {
    const saved = searching("1000"); saved.history!.headBlock = "1000";
    state.attempts.set(state.main, saved); render(<Panel />, { wrapper });
    expect(await screen.findByText(T.historyWaiting)).toBeInTheDocument();
    expect(screen.queryByText(T.historyRange("1,001", "1,000"))).not.toBeInTheDocument();
    expect(screen.queryByText(T.historyComplete)).not.toBeInTheDocument();
  });
  it("stops a running lookup and keeps the saved place for another search", async () => {
    state.attempts.set(state.main, searching());
    state.check.mockImplementationOnce((_main, _hash, signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.historyContinue }));
    expect(await screen.findByText(T.historySearching)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.historyStop }));
    expect(await screen.findByText(T.historyStopped)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: T.historyContinue })).toBeEnabled());
    expect(state.attempts.get(state.main)?.history?.nextBlock).toBe("1184");
    expect(screen.queryByText(T.checkFailed)).not.toBeInTheDocument();
    state.check.mockResolvedValueOnce({ ...searching("1000"), state: "confirmed", observedBlock: "1200" });
    await userEvent.click(screen.getByRole("button", { name: T.historyContinue }));
    expect(await screen.findByText(T.confirmed)).toBeInTheDocument();
    expect(state.start).not.toHaveBeenCalled();
  });
  it("keeps Stop reachable if a storage refresh fails during the search", async () => {
    state.attempts.set(state.main, searching());
    state.check.mockImplementationOnce((_main, _hash, signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.historyContinue }));
    state.readError = true; act(() => { window.dispatchEvent(new Event("storage")); });
    expect(await screen.findByText(T.readFailed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: T.historyStop })).toHaveClass("min-h-[44px]");
    await userEvent.click(screen.getByRole("button", { name: T.historyStop }));
    await waitFor(() => expect(state.check.mock.calls[0][2].aborted).toBe(true));
  });
  it("bounds work per click and leaves a continuation when older history remains", async () => {
    state.attempts.set(state.main, searching());
    state.check.mockImplementation(async () => searching(String(1184 - state.check.mock.calls.length)));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.historyContinue }));
    await waitFor(() => expect(state.check).toHaveBeenCalledTimes(REMOVAL_SEARCH_PAGES));
    await waitFor(() => expect(screen.getByRole("button", { name: T.historyContinue })).toBeEnabled());
    expect(state.attempts.get(state.main)?.state).toBe("pending");
    expect(state.start).not.toHaveBeenCalled();
  });
  it("keeps progress visible when this node cannot read older history", async () => {
    state.attempts.set(state.main, searching());
    state.check.mockRejectedValueOnce(new VenueError({ kind: "network", reason: "removal_history", message: T.historyFailed }));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.historyContinue }));
    expect(await screen.findByText(T.historyFailed)).toBeInTheDocument();
    expect(screen.getByText(T.historyProgress("16", "200"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
    expect(state.check).toHaveBeenCalledTimes(1);
  });
  it("restores pending state without sending and confirms only after checking", async () => {
    const saved = pending(); state.attempts.set(state.main, saved);
    const view = render(<Panel />, { wrapper });
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
    view.unmount(); render(<Panel />, { wrapper });
    state.check.mockResolvedValue({ ...saved, state: "confirmed", observedBlock: "1001" });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    expect(await screen.findByText(T.confirmed)).toBeInTheDocument();
    expect(state.start).not.toHaveBeenCalled();
    expect(state.reset).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: T.done }));
    expect(await screen.queryByText(T.confirmed)).not.toBeInTheDocument();
  });
  it("shows a check failure without hiding the saved pending request", async () => {
    state.attempts.set(state.main, pending()); state.check.mockRejectedValueOnce(new Error("offline"));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    expect(await screen.findByText(T.checkFailed)).toBeInTheDocument();
    expect(screen.getByText(T.pending)).toBeInTheDocument();
    expect(state.reset).not.toHaveBeenCalled();
  });
  it.each(["storage", DEVICE_REMOVAL_EVENT])("refreshes after a %s event", async (event) => {
    const view = render(<Panel />, { wrapper });
    await act(async () => undefined);
    expect(view.container).toBeEmptyDOMElement();
    state.attempts.set(state.main, pending());
    act(() => { window.dispatchEvent(new Event(event)); });
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
  });
  it("shows corrupt storage and offers rereading it", async () => {
    state.readError = true;
    render(<Panel />, { wrapper });
    expect(await screen.findByText(T.readFailed)).toBeInTheDocument();
    state.readError = false; state.attempts.set(state.main, pending());
    await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
  });
  it("does not reset or show an old wallet's late result under a new wallet", async () => {
    const saved = pending(); state.attempts.set(state.main, saved);
    let finish!: (value: RemovalAttempt) => void;
    state.check.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const view = render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    state.main = `0x${"33".repeat(32)}`; view.rerender(<Panel />);
    expect(state.check.mock.calls[0][2].aborted).toBe(true);
    await act(async () => { finish({ ...saved, state: "confirmed", observedBlock: "1001" }); });
    expect(state.reset).not.toHaveBeenCalled();
    expect(screen.queryByText(T.confirmed)).not.toBeInTheDocument();
  });
  it("does not report success or end trading when submission is uncertain", async () => {
    state.start.mockResolvedValue(pending());
    const success = vi.fn();
    const { result } = renderHook(() => useRemoveProxyAccount({ onSuccess: success }), { wrapper });
    await act(() => result.current.mutateAsync({ proxy: state.proxy, review: review(), selectedWallet: { address: state.main, signer: {} } as never }));
    expect(state.start).toHaveBeenCalledWith(state.main, state.proxy, expect.anything(), expect.objectContaining({ fee: "1", main: state.main, proxy: state.proxy }));
    expect(success).not.toHaveBeenCalled(); expect(state.reset).not.toHaveBeenCalled(); expect(state.forget).not.toHaveBeenCalled();
  });
  it("does not announce a late write result for a different selected wallet", async () => {
    const attempt = pending();
    let finish!: (value: RemovalAttempt) => void;
    state.start.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const success = vi.fn();
    const { result, rerender } = renderHook(() => useRemoveProxyAccount({ onSuccess: success }), { wrapper });
    let job!: Promise<unknown>;
    act(() => { job = result.current.mutateAsync({ proxy: state.proxy, review: review(), selectedWallet: { address: state.main, signer: {} } as never }); });
    await waitFor(() => expect(state.start).toHaveBeenCalled());
    state.main = `0x${"33".repeat(32)}`; rerender();
    await act(async () => { finish({ ...attempt, state: "confirmed", observedBlock: "1001" }); await job; });
    expect(success).not.toHaveBeenCalled(); expect(state.reset).not.toHaveBeenCalled();
  });
});
