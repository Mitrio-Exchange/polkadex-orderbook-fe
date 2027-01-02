import { DepositMinimumError } from "@/lib/wallet/transferProgress";
import { DEPOSIT_RECOVERY } from "@/copy/depositRecovery";
import { LOCAL_DEPOSIT_LIMIT } from "@/copy/localDepositLimit";
import { VenueError } from "@/venue/errors";
const transferError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: transferError } }));
import { TRANSFER_PROGRESS } from "@/copy/transferProgress";
import { SEND_TO_WALLET } from "@/copy/sendToWallet";
import { MOVE_FUNDS as M } from "@/copy/moveFunds";
import { render as rtlRender, screen, within } from "@testing-library/react";
let recoveryLoading = false;
let recoveryFailed = false;
vi.mock("@orderbook/core/hooks/useDepositRecovery", () => ({
  useDepositRecovery: () => ({ attempt: null, loading: recoveryLoading, failed: recoveryFailed }),
}));
vi.mock("@orderbook/core/hooks/useLocalDepositLimit", () => ({ useLocalDepositLimit: () => ({ limit: null, loading: false, failed: false }) }));
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { Transfer } from "./Transfer";
import { venueConfig } from "@/config/venue";
import { fundingContext, fundingState } from "@/lib/wallet/fundingDraft";
import { CHAIN } from "@/config/brand";
import { ADD_FUNDS } from "@/copy/addFunds";
import { DEVICE_ACCESS } from "@/copy/deviceAccess";
import { TERMS } from "@/copy/terms";
import { WALLET } from "@/lib/routes/wallet";

/*
 * No unlock gate on Transfer. The funding wallet signs both directions: the
 * settlement pallet's deposit one way, and the withdrawal request as the main
 * account the other (venue api.md §5.3), whose nonce is read through the
 * trading key's stored session. A locked trading key must not stop either.
 */

const depositMutate = vi.fn();
const withdrawMutate = vi.fn();
const nativeFunds = { asset: { id: "native", ticker: "Unit", decimal: 12 }, free: "50", freeText: "50", onChainBalance: "100" };
const localFunds = { ...nativeFunds, asset: { ...nativeFunds.asset, id: "local:7", ticker: "Other" } };
let funds = [nativeFunds];
const readCoins = vi.fn();
let readingCoins = false;
let balanceLoading = false;
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ enable: readCoins, isReading: readingCoins }),
}));
let catalogueState: "ready" | "loading" | "failed" = "ready";
let savedRequests: { nonce: number; asset: string; amount: string; decimals: number; ticker: string; state: string; seq: number | null; why?: string }[] = [];
let savedFailed = false;
let savedReading = false;
const retrySaved = vi.fn();
const resetSaved = vi.fn();

let addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
let keys: { address: string }[] = [{ address: "5Trade" }];
// The funding wallet's account, as the extension shares it; absent while the wallet reconnects.
let fundingWallet: { address: string } | undefined = { address: "5Main" };
let pair: { isLocked: boolean; unlock: (p: string) => void } | undefined;

vi.mock("@orderbook/core/hooks", () => ({
  useDeposit: () => ({ mutateAsync: depositMutate, loading: false }),
  useWithdraw: () => ({ mutateAsync: withdrawMutate, loading: false, attempts: savedRequests, readFailed: savedFailed, reading: savedReading, retrySaved, resetSaved }),
  useFunds: () => ({
    assetsState: catalogueState, loading: balanceLoading,
    walletBalanceState: "ready", tradingBalanceState: "ready", balances: funds,
  }),
  // A SUCCEEDED quote, so these tests exercise the normal path. The states
  // where the fee is unknown are covered in feeQuote.test.ts and
  // capacity.test.ts against the pure functions, which is where the decision
  // actually lives - rendering the form to assert a null is the long way round.
  useTransactionFee: () => ({ fee: 0.0128, feeText: "0.0128", success: true, loading: false }),
}));

vi.mock("@orderbook/core/providers/public/nativeApi", () => ({
  // The form prices the settlement pallet's deposit to get a real fee, and reads
  // the chain's existential deposit. The call only needs to BUILD; nothing is
  // signed or sent, so an object that records the arguments is enough.
  useNativeApi: () => ({
    api: {
      tx: { venueSettlement: { deposit: (asset: unknown, amount: string) => ({ asset, amount }) } },
      consts: { balances: { existentialDeposit: { toString: () => "1000000000" } } },
    },
  }),
}));

// Throws for a missing key, as @polkadot/ui-keyring does (learnings 7.9). The
// old mock returned undefined, which is the type's claim, not the behaviour.
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({
    wallet: {
      getPair: (address: string) => {
        if (!pair) throw new Error(`Unable to retrieve keypair '${address}'`);
        return pair;
      },
    },
  }),
}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: addresses }),
}));

vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({
    localTradingAccounts: keys,
    selectedWallet: fundingWallet,
  }),
}));

vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));

const render = (path: string) =>
  rtlRender(
    <MemoryRouter initialEntries={[path]}>
      <Transfer />
    </MemoryRouter>
  );

beforeEach(() => {
  recoveryLoading = recoveryFailed = false;
  transferError.mockClear();
  funds = [nativeFunds];
  catalogueState = "ready";
  readingCoins = balanceLoading = false;
  readCoins.mockReset().mockResolvedValue(undefined);
  savedRequests = []; savedFailed = false; savedReading = false; retrySaved.mockReset(); resetSaved.mockReset().mockResolvedValue(undefined);
  depositMutate.mockReset().mockResolvedValue(undefined);
  withdrawMutate.mockReset().mockResolvedValue(undefined);
  addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
  keys = [{ address: "5Trade" }];
  fundingWallet = { address: "5Main" };
  pair = { isLocked: true, unlock: vi.fn(() => { throw new Error("locked"); }) };
});

const typeAmount = async (v: string) =>
  userEvent.type(screen.getByPlaceholderText("0.00"), v);

describe("transfer coin list", () => {
  const picker = () => screen.getByRole("combobox", { name: M.coin });
  const confirm = () => screen.getByRole("button", { name: M.confirm });
  const retry = () => screen.getByRole("button", { name: "Read coins again" });
  const amount = () => screen.getByRole("textbox", { name: M.amount });
  const redraw = (view: ReturnType<typeof render>, path: string) =>
    view.rerender(<MemoryRouter initialEntries={[path]}><Transfer /></MemoryRouter>);

  it.each(["/wallet/send", "/wallet/transfer?direction=to-trading"])(
    "keeps the exact ID and amount across pending and failed reads, then retries at %s", async path => {
      const view = render(path);
      await typeAmount("2.123");
      expect(confirm()).toBeEnabled();
      // A shared retry can retain old rows and clear the last error before it resolves.
      readingCoins = true;
      redraw(view, path);
      expect.soft(picker()).toHaveDisplayValue(ADD_FUNDS.loadingCoin);
      expect.soft(picker()).toBeDisabled();
      expect.soft(amount()).toBeDisabled();
      expect.soft(confirm()).toBeDisabled();
      expect(screen.queryByRole("button", { name: M.max })).toBeNull();
      readingCoins = false;
      catalogueState = "failed";
      redraw(view, path);
      expect(picker()).toHaveDisplayValue("Could not read the coin list.");
      expect(picker()).toBeDisabled();
      expect(amount()).toHaveValue("2.123");
      expect(confirm()).toBeDisabled();
      expect(screen.queryByText(M.chooseCoin)).toBeNull();
      expect(screen.queryByText(ADD_FUNDS.chooseCoin)).toBeNull();
      retry().focus();
      await userEvent.keyboard("{Enter}");
      expect(readCoins).toHaveBeenCalledTimes(1);
      catalogueState = "ready";
      readingCoins = true;
      redraw(view, path);
      expect(picker()).toHaveDisplayValue(ADD_FUNDS.loadingCoin);
      expect(confirm()).toBeDisabled();
      expect(screen.queryByRole("button", { name: "Read coins again" })).toBeNull();
      funds = [localFunds, nativeFunds];
      readingCoins = false;
      redraw(view, path);
      expect(picker()).toHaveValue("native");
      expect(amount()).toHaveValue("2.123");
      expect(confirm()).toBeEnabled();
      expect(withdrawMutate).not.toHaveBeenCalled();
      expect(depositMutate).not.toHaveBeenCalled();
    }
  );

  it.each(["/wallet/send", "/wallet/transfer?direction=to-trading"])(
    "lets people correct an amount while offline without binding it to the first coin at %s", async path => {
      funds = [];
      catalogueState = "failed";
      const view = render(path);
      expect(amount()).toBeEnabled();
      await typeAmount("0");
      expect(amount()).toHaveAccessibleDescription(/greater than zero/i);
      await userEvent.clear(amount());
      await typeAmount("1.25");
      expect(amount()).toHaveFocus();
      expect(amount()).not.toHaveAttribute("aria-invalid", "true");
      expect(confirm()).toBeDisabled();
      catalogueState = "ready";
      funds = [localFunds, nativeFunds];
      redraw(view, path);
      expect(picker()).toHaveValue("");
      expect(amount()).toHaveValue("1.25");
      expect(confirm()).toBeDisabled();
      await userEvent.selectOptions(picker(), "native");
      expect(picker()).toHaveValue("native");
      expect(amount()).toHaveValue("1.25");
      expect(confirm()).toBeEnabled();
      await userEvent.selectOptions(picker(), "local:7");
      expect(amount()).toHaveValue("");
      expect(confirm()).toBeDisabled();
      expect(depositMutate).not.toHaveBeenCalled();
      expect(withdrawMutate).not.toHaveBeenCalled();
    }
  );

  it("offers a retry for an empty list and resolves the exact linked ID only after recovery", async () => {
    funds = [];
    const path = "/wallet/send?asset=local:7";
    const view = render(path);
    expect(picker()).toHaveDisplayValue("No coins are listed.");
    expect(picker()).toBeDisabled();
    expect(screen.queryByText(M.chooseCoin)).toBeNull();
    expect(screen.queryByText(ADD_FUNDS.chooseCoin)).toBeNull();
    await userEvent.click(retry());
    expect(readCoins).toHaveBeenCalledOnce();
    funds = [nativeFunds];
    balanceLoading = true;
    redraw(view, path);
    expect(picker()).toBeEnabled();
    expect(picker()).toHaveValue("");
    expect(screen.getByText(ADD_FUNDS.chooseCoin)).toBeVisible();
    expect(screen.queryByText(M.chooseCoin)).toBeNull();
    expect(confirm()).toBeDisabled();
    funds = [nativeFunds, localFunds];
    redraw(view, path);
    expect(picker()).toHaveValue("local:7");
    expect(amount()).toHaveValue("");
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it.each(["Unit", "Lost"])("does not silently bind an unresolved ticker %s after the list changes", async ticker => {
    const path = "/wallet/send?asset=" + ticker;
    funds = [nativeFunds, { ...localFunds, asset: { ...localFunds.asset, ticker: "Unit" } }];
    const view = render(path);
    expect(picker()).toHaveValue("");
    expect.soft(screen.queryByText(M.chooseCoin)).toBeNull();
    expect.soft(amount()).toBeDisabled();
    funds = [{ ...localFunds, asset: { ...localFunds.asset, ticker } }];
    redraw(view, path);
    expect.soft(picker()).toHaveValue("");
    expect(confirm()).toBeDisabled();
    await userEvent.selectOptions(picker(), "local:7");
    expect(picker()).toHaveValue("local:7");
    expect(amount()).toBeEnabled();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it.each(["Unit", "Lost"])("keeps a rejected %s ticker unselected through direction changes", async ticker => {
    const path = "/wallet/transfer?direction=to-trading&asset=" + ticker;
    funds = [nativeFunds, { ...localFunds, asset: { ...localFunds.asset, ticker: "Unit" } }];
    const view = render(path);
    expect(picker()).toHaveValue("");
    funds = [{ ...localFunds, asset: { ...localFunds.asset, ticker } }];
    readingCoins = ticker === "Lost";
    redraw(view, path);
    await userEvent.click(screen.getByRole("button", { name: M.toWallet }));
    readingCoins = false;
    redraw(view, path);
    expect.soft(picker()).toHaveValue("");
    expect.soft(amount()).toBeDisabled();
    expect(confirm()).toBeDisabled();
    await userEvent.selectOptions(picker(), "local:7");
    await userEvent.click(screen.getByRole("button", { name: M.toTrading }));
    expect(picker()).toHaveValue("local:7");
    expect(depositMutate).not.toHaveBeenCalled();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it.each(["asset=", "asset=native&asset=local:7"])("requires a choice for an invalid asset query %s", async query => {
    funds = [nativeFunds, localFunds];
    render("/wallet/send?" + query);
    expect(picker()).toHaveValue("");
    expect(picker()).toBeEnabled();
    expect(amount()).toBeDisabled();
    expect(confirm()).toBeDisabled();
    await userEvent.selectOptions(picker(), "local:7");
    expect(picker()).toHaveValue("local:7");
  });

  it.each(["reread", "reset"])("keeps focus at Coin after saved send %s while the list is unavailable", async action => {
    const path = "/wallet/send";
    savedFailed = true;
    catalogueState = "failed";
    const view = render(path);
    if (action === "reread") {
      screen.getByRole("button", { name: SEND_TO_WALLET.retryRead }).focus();
      await userEvent.keyboard("{Enter}");
      savedFailed = false;
      redraw(view, path);
    } else {
      resetSaved.mockImplementationOnce(async () => { savedFailed = false; });
      await userEvent.click(screen.getByText(SEND_TO_WALLET.resetTitle));
      await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.resetChecked }));
      await userEvent.click(screen.getByRole("button", { name: SEND_TO_WALLET.reset }));
      await screen.findByText(SEND_TO_WALLET.resetDone);
    }
    expect(picker()).toBeDisabled();
    expect(picker().parentElement).toHaveFocus();
    await userEvent.tab();
    expect(retry()).toHaveFocus();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it("preserves a chosen ID across a direction switch during a refresh", async () => {
    funds = [nativeFunds, localFunds];
    const path = "/wallet/transfer?direction=to-trading";
    const view = render(path);
    await userEvent.selectOptions(picker(), "local:7");
    await typeAmount("2");
    funds = [];
    catalogueState = "loading";
    redraw(view, path);
    await userEvent.click(screen.getByRole("button", { name: M.toWallet }));
    catalogueState = "ready";
    funds = [nativeFunds, localFunds];
    redraw(view, path);
    expect(picker()).toHaveValue("local:7");
    expect(amount()).toHaveValue("");
    expect(confirm()).toBeDisabled();
  });
});

describe("transfer", () => {
  it("the form is usable before anything else assumes it is", async () => {
    // Rule 13. Router, settings provider and a connected address all have to be
    // right before any of the tests below mean anything.
    render("/wallet/transfer?direction=to-trading");
    expect(screen.getByRole("button", { name: M.confirm })).toBeInTheDocument();
  });

  it("never asks for a password moving funding to trading", async () => {
    /*
      That leg is signed by the extension. `pair` is locked on purpose and must
      be ignored - it belongs to a key this direction does not touch.
    */
    render("/wallet/transfer?direction=to-trading");
    await typeAmount("1");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));

    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(depositMutate).toHaveBeenCalledOnce();
  });

  it("never asks for a password moving trading to funding either: the wallet signs it", async () => {
    // `pair` is locked on purpose; the withdrawal goes ahead without it.
    render("/wallet/transfer?direction=to-funding");
    await typeAmount("1");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));

    expect(withdrawMutate).toHaveBeenCalledWith(expect.objectContaining({ asset: "native", amount: "1" }));
    expect(screen.queryByLabelText(/password/i)).toBeNull();
  });

  it("offers no withdrawal until the funding wallet that signs it is there", async () => {
    // Just after a load the wallet is still reconnecting; a press then failed with "No signer
    // found" and "This transfer was not sent". The button now waits for the wallet.
    fundingWallet = undefined;
    render("/wallet/transfer?direction=to-funding");
    await typeAmount("1");
    expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
    expect(screen.getByText(M.walletFirst)).toBeInTheDocument();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it("says both directions stay on the settlement chain", async () => {
    // The sentence that stops someone reading this as an exit - which is what
    // the direction used to be called.
    //
    // Reads the name from CHAIN rather than spelling it. Pinned to the literal
    // "Polkadex", this broke on the rename even though the copy was correct.
    render("/wallet/transfer?direction=to-funding");
    // Asserted against the whole body, not getByText. The chain name is a JSX
    // expression, so it is its OWN text node and the sentence is split across
    // three - which is exactly what the old failure message said. A function
    // matcher would fix the split and introduce a worse bug: it matches every
    // ancestor too, and getByText throws when more than one element matches.
    expect(document.body.textContent).toContain(`stay on ${CHAIN.name}`);
  });

  it("limits each direction by the balance it spends", async () => {
    // Trading holds 50, funding holds 100. 80 is fine one way and too much the
    // other.
    render("/wallet/transfer?direction=to-funding");
    await typeAmount("80");
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("caps the Send to wallet gutters to leave space for the actions at high zoom", () => {
    render("/wallet/send");
    const transfer = screen.getByRole("heading", { name: M.sendTitle }).closest(".max-w-lg");
    expect(transfer).toHaveClass("max-sm:!px-[12px]");
  });

  it.each(["to-trading", "to-funding"])("reserves space for the full confirmation label in %s", direction => {
    render("/wallet/transfer?direction=" + direction);
    const confirm = screen.getByRole("button", { name: M.confirm });
    expect(confirm).toHaveTextContent(M.confirm);
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveClass("min-h-[44px]", "max-sm:!px-[8px]");
  });

  it("keeps confirmation distinct from the selected direction", () => {
    render("/wallet/transfer?direction=to-trading");
    const selected = screen.getByRole("button", { name: M.toTrading, pressed: true });
    expect(selected).toHaveClass("bg-surface-2", "text-text");
    expect(screen.getByRole("button", { name: M.confirm })).toHaveClass("bg-accent");
  });

  it.each([
    ["to-trading", M.inWallet, M.ready],
    ["to-funding", M.ready, M.inWallet],
  ])("names both transfer endpoints in reading order for %s", async (direction, source, destination) => {
    render("/wallet/transfer?direction=" + direction);
    const coin = screen.getByRole("combobox", { name: M.coin });
    const from = screen.getByText("From", { selector: "dt" });
    const to = screen.getByText("To", { selector: "dt" });
    expect(from).toBeVisible();
    expect(to).toBeVisible();
    expect(from.nextElementSibling).toBe(screen.getByText(source, { selector: "dd" }));
    expect(to.nextElementSibling).toBe(screen.getByText(destination, { selector: "dd" }));
    expect(from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(to.compareDocumentPosition(coin) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await typeAmount("1..2");
    const amount = screen.getByRole("textbox", { name: M.amount });
    expect(amount).toHaveFocus();
    expect(amount).toHaveAttribute("aria-invalid", "true");
    await userEvent.clear(amount);
    await typeAmount("0.123");
    expect(amount).toHaveFocus();
    expect(amount).toHaveValue("0.123");
    expect(coin).toHaveValue("native");
    expect(from.nextElementSibling).toHaveTextContent(source);
    expect(to.nextElementSibling).toHaveTextContent(destination);
    expect(depositMutate).not.toHaveBeenCalled();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it.each(["/wallet/send", "/wallet/transfer?direction=to-trading&asset=local:7"])(
    "waits for the coin list before requesting a selection at %s", path => {
      // The catalogue can still be pending before either balance query starts.
      funds = [];
      catalogueState = "loading";
      render(path);
      const picker = screen.getByRole("combobox", { name: M.coin });
      expect.soft(picker).toHaveDisplayValue(ADD_FUNDS.loadingCoin);
      expect.soft(picker).toBeDisabled();
      expect.soft(screen.queryByText(M.chooseCoin)).toBeNull();
      expect.soft(screen.queryByText(ADD_FUNDS.chooseCoin)).toBeNull();
      expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
      expect(depositMutate).not.toHaveBeenCalled();
      expect(withdrawMutate).not.toHaveBeenCalled();
    }
  );

  it("preserves keyboard focus on the newly chosen direction without moving funds", async () => {
    render("/wallet/transfer?direction=to-trading");
    const user = userEvent.setup();
    screen.getByRole("button", { name: M.toTrading }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: M.toWallet })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: M.toWallet, pressed: true })).toHaveFocus();
    expect(screen.getByRole("heading", { name: M.sendTitle })).toBeVisible();
    const add = screen.getByRole("button", { name: M.toTrading, pressed: false });
    expect(add.parentElement).toHaveClass("flex-wrap", "[&>button]:text-[0.8125rem]", "[&>button[aria-pressed=true]]:underline");
    await user.tab({ shift: true });
    expect(add).toHaveFocus();
    await user.keyboard(" ");
    const active = screen.getByRole("button", { name: M.toTrading, pressed: true });
    expect(active).toHaveFocus();
    expect(active).toHaveClass("min-h-[44px]", "border-current");
    expect(screen.getByRole("button", { name: M.toWallet, pressed: false })).toHaveClass("border-transparent");
    expect(screen.getByRole("heading", { name: M.addTitle })).toBeVisible();
    expect(depositMutate).not.toHaveBeenCalled();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it.each(["ready", "failed", "moved", "changed wallet", "changed sender", "sender switched back"])("follows a keyboard switch through a deposit check (%s)", async outcome => {
    const page = () => <MemoryRouter initialEntries={["/wallet/transfer?direction=to-funding"]}>
      <button>Outside</button><Transfer />
    </MemoryRouter>;
    recoveryLoading = true;
    const view = rtlRender(page());
    const add = () => screen.getByRole("button", { name: M.toTrading });
    expect(document.body).toHaveFocus();
    add().focus();
    await userEvent.keyboard(" ");
    expect(screen.getByText(DEPOSIT_RECOVERY.loading)).toBeVisible();
    const outside = screen.getByRole("button", { name: "Outside" });
    if (outcome === "moved") outside.focus();
    if (outcome === "changed wallet") addresses = { mainAddress: "5Other", tradeAddress: "5Trade" };
    if (outcome === "changed sender" || outcome === "sender switched back") {
      fundingWallet = { address: "5NewSender" };
      if (outcome === "sender switched back") {
        view.rerender(page());
        fundingWallet = { address: "5Main" };
      }
    }
    recoveryLoading = false;
    recoveryFailed = outcome === "failed";
    view.rerender(page());
    if (outcome === "ready") expect(add()).toHaveFocus();
    if (outcome === "failed") expect(screen.getByText(DEPOSIT_RECOVERY.readFailed)).toHaveFocus();
    if (outcome === "moved") expect(outside).toHaveFocus();
    if (outcome === "changed wallet") expect(add()).not.toHaveFocus();
    if (outcome === "changed sender" || outcome === "sender switched back") expect(add()).not.toHaveFocus();
    expect(depositMutate).not.toHaveBeenCalled();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it("opens in the direction the link asked for", async () => {
    render("/wallet/transfer?direction=to-funding");
    expect(screen.getByRole("button", { name: M.toWallet })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: M.sendTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: M.confirm })).toBeInTheDocument();
  });

  it("says before the wallet opens that the network sends the coins, and the fallback's fee", () => {
    // Review of sprint 2: the send form showed "Confirm in wallet" and nothing
    // about the collect step that follows. Since ruling 74 the network pays a
    // ready send, and collecting by hand, with its fee, is the fallback.
    render("/wallet/transfer?direction=to-funding");
    const confirm = screen.getByRole("button", { name: M.confirm });
    for (const line of [SEND_TO_WALLET.collect, SEND_TO_WALLET.collectFallback]) {
      expect(screen.getByText(line).compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("does not show the collect step when adding funds", () => {
    // Twin of the above: the probe finds the sentence only where it belongs.
    render("/wallet/transfer?direction=to-trading");
    expect(screen.getByRole("button", { name: M.confirm })).toBeInTheDocument();
    expect(screen.queryByText(SEND_TO_WALLET.collect)).toBeNull();
    expect(screen.queryByText(SEND_TO_WALLET.collectFallback)).toBeNull();
  });

  it("names the page for the way the coins move, never funding or trading account", async () => {
    // Review 2026-11-18, 2.2 stuck point 8: Add funds landed on "Transfer".
    render("/wallet/transfer?direction=to-trading");
    expect(screen.getByRole("heading", { name: M.addTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: M.toTrading })).toHaveAttribute("aria-pressed", "true");
    expect(document.body.textContent).toContain(M.inWallet);
    expect(document.body.textContent?.toLowerCase()).not.toContain("funding");
    expect(document.body.textContent?.toLowerCase()).not.toContain("trading account");
  });

  /*
    Review 2026-11-18, 3.1 C6. Without a trading key the form said one "is
    created the first time you trade", which is false: it is set up in the
    connect flow. It now says so and links to where setup lives.
  */
  it("without a trading key, says to set this device up and links to where that happens", async () => {
    keys = [];
    render("/wallet/transfer?direction=to-trading");
    expect(screen.getByText(ADD_FUNDS.needsDevice)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: DEVICE_ACCESS.setup })).toHaveAttribute("href", WALLET.accounts);
  });

  it("with a trading key, shows neither", async () => {
    // Positive twin: the same queries find nothing only because the key exists.
    render("/wallet/transfer?direction=to-trading");
    expect(screen.queryByText(ADD_FUNDS.needsDevice)).toBeNull();
    expect(screen.queryByRole("link", { name: DEVICE_ACCESS.setup })).toBeNull();
  });
});

describe("canonical Send to wallet", () => {
  it.each(["0", "1..2", "0.0000000000001"])("describes the amount correction for %s", async raw => {
    render("/wallet/send");
    await typeAmount(raw);
    expect.soft(screen.getByRole("alert")).toHaveClass("text-xs");
    const input = screen.getByPlaceholderText("0.00");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(expect.stringContaining(screen.getByRole("alert").textContent!));
    await userEvent.click(screen.getByRole("button", { name: M.max }));
    expect(input).toHaveValue("50");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/50 Unit/);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("describes the amount above capacity after the fee and reserve", async () => {
    render("/wallet/transfer?direction=to-trading");
    await typeAmount("100");
    const input = screen.getByPlaceholderText("0.00");
    const warning = screen.getByRole("alert");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(expect.stringContaining(warning.textContent!));
  });

  it("keeps setup requirements separate from amount validation", async () => {
    keys = [];
    render("/wallet/send");
    await typeAmount("2");
    const input = screen.getByPlaceholderText("0.00");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/50 Unit/);
    expect(input).not.toHaveAccessibleDescription(expect.stringContaining(ADD_FUNDS.needsDevice));
    expect(screen.getByRole("link", { name: DEVICE_ACCESS.setup })).toHaveClass("min-h-[44px]");
    expect.soft(screen.getByRole("link", { name: DEVICE_ACCESS.setup })).toHaveClass("text-text", "underline", "trade-focus");
  });

  it.each([TERMS.history, M.otherNetwork])("gives the %s link a touch target", name => {
    render("/wallet/send");
    expect(screen.getByRole("link", { name })).toHaveClass("min-h-[44px]");
    expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "trade-focus");
    // Leave the 4px focus indicator clear of the preceding instructions.
    expect(screen.getByRole("link", { name })).toHaveClass("mt-1");
  });

  it.each(["/wallet/send", "/wallet/transfer?direction=to-trading"])("marks network guidance in blue at %s", path => {
    render(path);
    const route = screen.getByRole("link", { name: M.otherNetwork });
    expect(route.parentElement?.previousElementSibling).toHaveClass("text-info");
    expect(route).toHaveAttribute("href", WALLET.bridge);
  });

  it.each([
    ["/wallet/send", M.ready, "9007199254740993.000000000000000001", "9,|007,|199,|254,|740,|993|.000|000|000|000|000|001"],
    ["/wallet/transfer?direction=to-trading", "Unlocked in wallet", "1234567.1234567", "1,|234,|567|.123|4567"],
    ["/wallet/send", M.ready, "1000", "1,|000"],
    ["/wallet/send", M.ready, "0.01", "0|.01"],
  ])("keeps exact available balance groups for %s (%s, %s)", async (path, label, value, groups) => {
    const ticker = "LONG.ASSET,1234";
    funds = [{
      ...nativeFunds, asset: { ...nativeFunds.asset, ticker, decimal: 18 },
      freeText: path === "/wallet/send" ? value : "42",
      onChainBalance: path === "/wallet/send" ? "37" : value,
    }];
    render(path);
    const input = screen.getByRole("textbox", { name: M.amount });
    const field = document.getElementById(input.getAttribute("aria-describedby")!.split(" ")[0])!;
    const expected = label + ": " + groups + " " + ticker;
    expect(input).toHaveAccessibleDescription(expected.replaceAll("|", ""));
    expect.soft(Array.from(field.childNodes, node => node.nodeName === "WBR" ? "|" : node.textContent).join("")).toBe(expected);
    const max = screen.getByRole("button", { name: M.max });
    await userEvent.click(max);
    expect(input).toHaveValue(path === "/wallet/send" ? value : "1234567.1096567");
    expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled();
    expect(withdrawMutate).not.toHaveBeenCalled();
    expect(depositMutate).not.toHaveBeenCalled();
  });

  it("names the amount independently of Max and describes the available balance", () => {
    render("/wallet/send");
    const input = screen.getByPlaceholderText("0.00");
    expect(input).toHaveAccessibleName(M.amount);
    expect(input).toHaveAccessibleDescription(/50 Unit/);
    expect(screen.getByRole("button", { name: M.max }).closest("label")).toBeNull();
  });

  it.each(["/wallet/send", "/wallet/transfer?direction=to-trading"])("describes an invalid amount and clears the error after correction at %s", async path => {
    render(path);
    const input = screen.getByPlaceholderText("0.00");
    await typeAmount("1000");
    const warning = screen.getByRole("alert");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(expect.stringContaining(warning.textContent!));
    await userEvent.clear(input);
    await typeAmount("2");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/Unit/);
    expect(warning).not.toBeInTheDocument();
    expect(withdrawMutate).not.toHaveBeenCalled();
    expect(depositMutate).not.toHaveBeenCalled();
  });

  it("shows the destination and submits only the spendable trading balance, even with a deposit direction in the link", async () => {
    render("/wallet/send/?direction=to-trading&asset=native");
    expect(screen.getByRole("heading", { name: M.sendTitle })).toBeVisible();
    expect(screen.getByText("Goes to your wallet")).toBeVisible();
    expect(screen.getByText("5Main")).toBeVisible();
    expect(screen.queryByRole("button", { name: M.toTrading })).toBeNull();
    expect(screen.getByRole("link", { name: M.otherNetwork })).toHaveAttribute("href", WALLET.bridge);
    expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
    await userEvent.click(screen.getByRole("button", { name: M.max }));
    expect(screen.getByPlaceholderText("0.00")).toHaveValue("50");
    expect(withdrawMutate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(withdrawMutate).toHaveBeenCalledOnce();
    expect(withdrawMutate).toHaveBeenCalledWith(expect.objectContaining({ asset: "native", amount: "50" }));
    expect(depositMutate).not.toHaveBeenCalled();
  });

  it("keeps the send connected to its wallet and clears a previous wallet's amount", async () => {
    const path = "/wallet/send?asset=native";
    const view = render(path);
    await typeAmount("3");
    addresses.mainAddress = "5Other";
    view.rerender(<MemoryRouter initialEntries={[path]}><Transfer /></MemoryRouter>);
    expect(screen.getByText("5Other")).toBeVisible();
    expect(screen.queryByText("5Main")).toBeNull();
    expect(screen.getByPlaceholderText("0.00")).toHaveValue("");
    expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it("keeps the chosen coin, the wallet destination and collection guidance on the same screen", () => {
    render("/wallet/send?asset=unavailable");
    expect(screen.getByText(SEND_TO_WALLET.collect)).toBeVisible();
    expect(screen.getByText(SEND_TO_WALLET.collectFallback)).toBeVisible();
    expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
    expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
    expect(withdrawMutate).not.toHaveBeenCalled();
  });
});

it("ignores a valid Add funds draft on Send to wallet and keeps the requested coin", () => {
  const context = fundingContext(addresses.mainAddress, venueConfig.ok ? venueConfig.config : null);
  expect(context).not.toBeNull();
  const state = fundingState(context, "local:2", "9");
  rtlRender(<MemoryRouter initialEntries={[{ pathname: "/wallet/send", search: "?asset=native", state }]}><Transfer /></MemoryRouter>);
  expect(screen.getByRole("combobox")).toHaveValue("native");
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("");
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect(screen.queryByText(ADD_FUNDS.ignored)).toBeNull();
});

it("asks a signed-out visitor to connect their wallet before showing send controls", () => {
  addresses.mainAddress = "";
  render("/wallet/send");
  expect(screen.getByText("Connect your wallet to send coins to it")).toBeVisible();
  expect(screen.queryByRole("button", { name: M.confirm })).toBeNull();
});

it("uses the plain send wording before opening the wallet", () => {
  render("/wallet/send");
  expect(screen.getByText("Goes to your wallet")).toBeVisible();
  const text = (document.body.textContent ?? "").toLowerCase();
  for (const word of ["withdraw", "funding", "trading account", "chain", "bridge"]) expect(text).not.toContain(word);
});

it.each(["/wallet/send", "/wallet/send?asset=Unit", "/wallet/transfer?direction=to-funding", "/wallet/transfer?direction=to-trading&asset=native"])("keeps the same selected coin through balance refreshes (%s)", async path => {
  funds = [nativeFunds, localFunds];
  const view = render(path);
  expect(screen.getByRole("combobox")).toHaveValue("native");
  await typeAmount("3");
  funds = [localFunds, { ...nativeFunds, asset: { ...nativeFunds.asset, ticker: "Renamed" } }];
  const redraw = () => view.rerender(<MemoryRouter initialEntries={[path]}><Transfer /></MemoryRouter>);
  redraw();
  expect(screen.getByRole("combobox")).toHaveValue("native");
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("3");
  funds = [{ ...localFunds, asset: { ...localFunds.asset, ticker: "native" } }];
  redraw();
  expect(screen.getByRole("combobox")).toHaveValue("");
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it.each(["/wallet/send", "/wallet/transfer?direction=to-trading"])("shows the selected coin ID outside the closed picker at %s", async path => {
  const id = "local:340282366920938463463374607431768211455";
  funds = [nativeFunds, { ...localFunds, asset: { ...localFunds.asset, id, ticker: "Unit" } }];
  render(path);
  const coin = screen.getByRole("combobox", { name: M.coin });
  const outsidePicker = { selector: ":not(option)" };
  expect(coin).toHaveValue("native");
  expect.soft(screen.queryByText("Unit (native)", outsidePicker)).toBeVisible();
  expect(screen.queryByText(`Unit (${id})`, outsidePicker)).not.toBeInTheDocument();
  await typeAmount("3");
  await userEvent.selectOptions(coin, id);
  expect(coin).toHaveValue(id);
  expect(coin).toHaveAccessibleName(M.coin);
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("");
  expect(screen.queryByText("Unit (native)", outsidePicker)).not.toBeInTheDocument();
  expect.soft(screen.queryByText(`Unit (${id})`, outsidePicker)).toBeVisible();
  expect(depositMutate).not.toHaveBeenCalled();
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it("keeps the closed Coin label in step with the exact linked asset through refresh and loss", async () => {
  const path = "/wallet/send?asset=local%3A7";
  const twin = { ...localFunds, asset: { ...localFunds.asset, ticker: "Unit" } };
  funds = [nativeFunds, twin];
  const view = render(path);
  const refresh = () => view.rerender(<MemoryRouter initialEntries={[path]}><Transfer /></MemoryRouter>);
  const coin = screen.getByRole("combobox", { name: M.coin });
  const outside = (name: string) => screen.queryByText(name, { selector: ":not(option)" });
  expect.soft(outside("Unit (local:7)")).toBeVisible();
  await typeAmount("2");
  funds = [localFunds, nativeFunds];
  refresh();
  expect(coin).toHaveValue("local:7");
  expect(coin).toHaveDisplayValue("Other");
  expect.soft(outside("Other")).toBeVisible();
  expect(outside("Unit (local:7)")).not.toBeInTheDocument();
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("2");
  funds = [nativeFunds];
  refresh();
  expect(coin).toHaveValue("");
  expect(outside("Other")).not.toBeInTheDocument();
  expect.soft(outside(ADD_FUNDS.pickCoin)).toBeVisible();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  funds = [twin, nativeFunds];
  refresh();
  expect.soft(outside("Unit (local:7)")).toBeVisible();
  expect(coin).toHaveValue("local:7");
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it("requires a coin ID for an ambiguous ticker and identifies both options", async () => {
  funds = [nativeFunds, { ...localFunds, asset: { ...localFunds.asset, ticker: "Unit" } }];
  render("/wallet/send?asset=Unit");
  expect(screen.getByRole("combobox")).toHaveValue("");
  expect(screen.getByText("More than one coin has this name. Choose the coin by its ID.")).toBeVisible();
  expect(screen.getByRole("option", { name: "Unit (native)" })).toBeVisible();
  expect.soft(screen.queryByText(ADD_FUNDS.pickCoin, { selector: ":not(option)" })).toBeVisible();
  expect(screen.queryByText(/^Unit \(/, { selector: ":not(option)" })).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole("combobox"), screen.getByRole("option", { name: "Unit (local:7)" }));
  await typeAmount("1");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(withdrawMutate).toHaveBeenCalledWith(expect.objectContaining({ asset: "local:7", amount: "1" }));
});

it("prefers an exact coin ID over another coin's ticker and explains when a bridge transfer follows", () => {
  funds = [{ ...localFunds, asset: { ...localFunds.asset, ticker: "native" } }, nativeFunds];
  render("/wallet/send?asset=native");
  expect(screen.getByRole("combobox")).toHaveValue("native");
  expect(screen.getByText("Coins go to your wallet first. From there you can move them to another network.")).toBeVisible();
});

it.each(["native", "local:4"])("does not resolve an absent coin ID %s as a ticker", id => {
  funds = [{ ...localFunds, asset: { ...localFunds.asset, ticker: id } }];
  render("/wallet/send?asset=" + encodeURIComponent(id));
  expect(screen.getByRole("combobox")).toHaveValue("");
  expect(screen.getByText(ADD_FUNDS.chooseCoin)).toBeVisible();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
});

it("restores a saved send on entry with its exact units, coin ID and original request number", async () => {
  savedRequests = [{ nonce: 17, asset: "local:7", amount: "9007199254740993", decimals: 6, ticker: "OLD", state: "pending", seq: null }];
  render("/wallet/send");
  expect(screen.getByText("Sends saved on this device")).toBeVisible();
  expect(screen.getByText("9007199254.740993 OLD (local:7)")).toBeVisible();
  expect(screen.getByText("Request 17")).toBeVisible();
  const pending = screen.getByText(SEND_TO_WALLET.pending);
  expect(pending).toBeVisible();
  expect(pending).toHaveTextContent(/no clear reply/i);
  expect(pending).toHaveTextContent(TERMS.history);
  expect(pending).toHaveTextContent(/do not send.*again/i);
  const saved = within(screen.getByRole("region", { name: SEND_TO_WALLET.saved }));
  const history = saved.getByRole("link", { name: new RegExp(TERMS.history) });
  expect(history).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it("distinguishes a received request and a refusal from arrival in the wallet", () => {
  const common = { asset: "native", amount: "5", decimals: 0, ticker: "Unit" };
  savedRequests = [{ ...common, nonce: 3, state: "requested", seq: 40 }, { ...common, nonce: 4, state: "refused", seq: null }];
  render("/wallet/transfer?direction=to-funding");
  expect(screen.getByText("Exchange record 40")).toBeVisible();
  const received = screen.getByText(SEND_TO_WALLET.received);
  expect(received).toBeVisible();
  expect(received).toHaveTextContent(/exchange got your request/i);
  expect(received).toHaveTextContent(/check your wallet/i);
  expect(received).toHaveTextContent(TERMS.history);
  expect(received).toHaveTextContent(/collect/i);
  expect(withdrawMutate).not.toHaveBeenCalled();
  expect(screen.getByText(`The exchange said no to this request. Check the amount and your balance in ${TERMS.funds}.`)).toBeVisible();
  expect(screen.getByRole("link", { name: TRANSFER_PROGRESS.activity })).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
});

it("explains a failed recovery read and holds confirmation while the saved send is unreadable", async () => {
  savedFailed = true;
  render("/wallet/send");
  await typeAmount("1");
  const warning = screen.getByText(SEND_TO_WALLET.readFailed);
  expect(warning).toBeVisible();
  expect(warning).toHaveTextContent(SEND_TO_WALLET.retryRead);
  expect(warning).toHaveTextContent(/do not send.*again/i);
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it("holds a matching pending amount before the wallet opens and allows a different amount", async () => {
  savedRequests = [{ nonce: 17, asset: "native", amount: "1000000000000", decimals: 12, ticker: "Unit", state: "pending", seq: null }];
  render("/wallet/send");
  await typeAmount("1.00");
  const confirm = screen.getByRole("button", { name: M.confirm });
  expect(confirm).toBeDisabled();
  await userEvent.clear(screen.getByPlaceholderText("0.00"));
  await typeAmount("2");
  expect(confirm).toBeEnabled();
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it.each([
  ["withdrawal_pending", SEND_TO_WALLET.pending],
  ["withdrawal_changed", SEND_TO_WALLET.changed],
  ["withdrawal_storage", SEND_TO_WALLET.readFailed],
  ["withdrawal_storage", SEND_TO_WALLET.writeBefore],
] as const)("keeps the saved send advice inline and in the notification for %s (%s)", async (reason, message) => {
  withdrawMutate.mockRejectedValueOnce(new VenueError({ kind: "invalid", reason, message }));
  render("/wallet/send");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByRole("alert")).toHaveTextContent(message);
  expect(screen.queryByText(TRANSFER_PROGRESS.notSent)).not.toBeInTheDocument();
  expect(transferError).toHaveBeenCalledWith(message);
  expect(withdrawMutate).toHaveBeenCalledOnce();
});

it.each(["/wallet/send", "/wallet/transfer?direction=to-trading"])("keeps private wallet errors out of transfer notifications at %s", async path => {
  const mutate = path === "/wallet/send" ? withdrawMutate : depositMutate;
  mutate.mockRejectedValueOnce(new Error("private-wallet-detail"));
  render(path);
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(mutate).toHaveBeenCalledOnce();
  expect(screen.getByRole("alert")).toHaveTextContent(TRANSFER_PROGRESS.notSent);
  expect(transferError).toHaveBeenCalledWith(TRANSFER_PROGRESS.notSent);
  expect(JSON.stringify(transferError.mock.calls)).not.toContain("private-wallet-detail");
});

it("offers the named read action and holds confirmation after a late storage failure", async () => {
  withdrawMutate.mockRejectedValueOnce(new VenueError({
    kind: "invalid", reason: "withdrawal_storage", message: SEND_TO_WALLET.readFailed,
  }));
  render("/wallet/send");
  await typeAmount("2");
  const confirm = screen.getByRole("button", { name: M.confirm });
  await userEvent.click(confirm);
  expect(confirm).toBeDisabled();
  retrySaved.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const retry = screen.getByRole("button", { name: SEND_TO_WALLET.retryRead });
  await userEvent.click(retry);
  expect(confirm).toBeDisabled();
  await userEvent.click(retry);
  expect(confirm).toBeEnabled();
  expect(retrySaved).toHaveBeenCalledTimes(2);
  expect(withdrawMutate).toHaveBeenCalledOnce();
});

it.each([DEPOSIT_RECOVERY.otherTab, DEPOSIT_RECOVERY.noLocks, DEPOSIT_RECOVERY.storage,
  LOCAL_DEPOSIT_LIMIT.changed, ADD_FUNDS.coinDetails, TRANSFER_PROGRESS.notReady])(
  "retains the known add funds remedy %s", async message => {
    depositMutate.mockRejectedValueOnce(new Error(message));
    render("/wallet/transfer?direction=to-trading");
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(transferError).toHaveBeenCalledWith(message);
  },
);

it.each([SEND_TO_WALLET.amountError, SEND_TO_WALLET.coinDetails])("keeps the known send remedy %s", async message => {
  withdrawMutate.mockRejectedValueOnce(new VenueError({ kind: "invalid", message }));
  render("/wallet/send");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByRole("alert")).toHaveTextContent(message);
  expect(transferError).toHaveBeenCalledWith(message);
});

it("never displays arbitrary storage details even with a known reason", async () => {
  withdrawMutate.mockRejectedValueOnce(new VenueError({
    kind: "invalid", reason: "withdrawal_storage", message: "private-storage-detail",
  }));
  render("/wallet/send");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByRole("alert")).toHaveTextContent(TRANSFER_PROGRESS.notSent);
  expect(transferError).toHaveBeenCalledWith(TRANSFER_PROGRESS.notSent);
});

it("shows the live deposit minimum from structured data", async () => {
  const error = new DepositMinimumError("1.25", "Unit");
  error.message = "private-detail";
  depositMutate.mockRejectedValueOnce(error);
  render("/wallet/transfer?direction=to-trading");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByRole("alert")).toHaveTextContent(LOCAL_DEPOSIT_LIMIT.keep("1.25", "Unit"));
  expect(transferError).toHaveBeenCalledWith(LOCAL_DEPOSIT_LIMIT.keep("1.25", "Unit"));
});

it("retains a broadcast reference even without a progress callback", async () => {
  const hash = "0x" + "ab".repeat(32);
  depositMutate.mockImplementationOnce(({ onBroadcast }) => {
    onBroadcast(hash);
    throw new Error("private-network-detail");
  });
  render("/wallet/transfer?direction=to-trading");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByText(TRANSFER_PROGRESS.unknown)).toBeVisible();
  expect(screen.getByText(hash)).toBeVisible();
  expect(transferError).not.toHaveBeenCalled();
});

it("reads a wallet error message only once before rendering approved copy", async () => {
  const error = new Error();
  Object.defineProperty(error, "message", { get: vi.fn().mockReturnValueOnce(SEND_TO_WALLET.coinDetails).mockReturnValue("private-detail") });
  withdrawMutate.mockRejectedValueOnce(error);
  render("/wallet/send");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByRole("alert")).toHaveTextContent(SEND_TO_WALLET.coinDetails);
  expect(transferError).toHaveBeenCalledWith(SEND_TO_WALLET.coinDetails);
});

it.each(["request", "network"])("keeps a thrown error after %s progress uncertain", async phase => {
  const sending = phase === "request";
  const mutate = sending ? withdrawMutate : depositMutate;
  mutate.mockImplementationOnce(({ onProgress }) => {
    onProgress(phase);
    throw new Error("private-network-detail");
  });
  render(sending ? "/wallet/send" : "/wallet/transfer?direction=to-trading");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByText(TRANSFER_PROGRESS.unknown)).toBeVisible();
  expect(screen.getByText(TRANSFER_PROGRESS.noRepeat)).toBeVisible();
  expect(screen.queryByRole("button", { name: M.confirm })).toBeNull();
  expect(transferError).not.toHaveBeenCalled();
});

it("tells the sender where the request can be read again after confirmation", async () => {
  withdrawMutate.mockResolvedValue({ state: "requested", seq: 12 });
  render("/wallet/send");
  await typeAmount("2");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByText("Open Send to wallet on this device to see your saved request.")).toBeVisible();
});

it("gives the saved send retry a touch target", () => {
  savedFailed = true;
  render("/wallet/send");
  const retry = screen.getByRole("button", { name: SEND_TO_WALLET.retryRead });
  expect(retry).toHaveClass("min-h-[44px]");
});

it("gives saved send History a touch target without moving focus on entry", () => {
  savedRequests = [{ nonce: 1, asset: "native", amount: "5", decimals: 0, ticker: "Unit", state: "pending", seq: null }];
  render("/wallet/transfer?direction=to-funding");
  const region = screen.getByRole("region", { name: SEND_TO_WALLET.saved });
  expect(region).not.toHaveFocus();
  expect(within(region).getByRole("link")).toHaveClass("min-h-[44px]");
  expect.soft(within(region).getByRole("link")).toHaveClass("text-text", "underline", "trade-focus");
});

it("moves keyboard focus from a successful retry to the recovered sends", async () => {
  savedFailed = true;
  const route = <MemoryRouter initialEntries={["/wallet/send"]}><Transfer /></MemoryRouter>;
  const view = rtlRender(route);
  const retry = screen.getByRole("button", { name: SEND_TO_WALLET.retryRead });
  retry.focus();
  await userEvent.keyboard("{Enter}");
  expect(retrySaved).toHaveBeenCalledOnce();
  savedFailed = false;
  savedRequests = [{ nonce: 1, asset: "native", amount: "5", decimals: 0, ticker: "Unit", state: "pending", seq: null }];
  view.rerender(<MemoryRouter initialEntries={["/wallet/send"]}><Transfer /></MemoryRouter>);
  const region = screen.getByRole("region", { name: SEND_TO_WALLET.saved });
  expect(region).toHaveFocus();
  await userEvent.tab();
  expect(within(region).getByRole("link")).toHaveFocus();
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it("describes why the saved send retry is needed", () => {
  savedFailed = true;
  render("/wallet/send");
  expect(screen.getByRole("button", { name: SEND_TO_WALLET.retryRead })).toHaveAccessibleDescription(SEND_TO_WALLET.readFailed);
});

it.each([true, false])("keeps a pending saved read accessible and respects deliberate blur (%s)", async blur => {
  savedFailed = true;
  const route = () => <MemoryRouter initialEntries={["/wallet/send"]}><Transfer /></MemoryRouter>;
  const view = rtlRender(route());
  const retry = screen.getByRole("button", { name: SEND_TO_WALLET.retryRead });
  retry.focus();
  await userEvent.keyboard("{Enter}");
  savedFailed = false;
  savedReading = true;
  view.rerender(route());
  expect(retry).toHaveFocus();
  expect(retry).toHaveAttribute("aria-disabled", "true");
  await userEvent.keyboard("{Enter}");
  expect(retrySaved).toHaveBeenCalledOnce();
  if (blur) retry.blur();
  savedReading = false;
  view.rerender(route());
  expect(retry).not.toBeInTheDocument();
  if (blur) expect(document.body).toHaveFocus();
  else expect(screen.getByRole("combobox")).toHaveFocus();
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it("lets the sender reread a failed local record without sending coins", async () => {
  savedFailed = true;
  render("/wallet/send");
  await userEvent.click(screen.getByRole("button", { name: "Read saved sends again" }));
  expect(retrySaved).toHaveBeenCalledOnce();
  expect(withdrawMutate).not.toHaveBeenCalled();
});

it("keeps the confirmation above older requests when this device has saved sends", () => {
  savedRequests = [{ nonce: 1, asset: "native", amount: "1", decimals: 12, ticker: "Unit", state: "requested", seq: 3 }];
  render("/wallet/send");
  const confirm = screen.getByRole("button", { name: M.confirm });
  const saved = screen.getByRole("heading", { name: "Sends saved on this device" });
  expect(confirm.compareDocumentPosition(saved) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("opens the exact Add coin when another ticker matches its id", () => {
  funds = [{ ...localFunds, asset: { ...localFunds.asset, ticker: "native" } }, nativeFunds];
  render("/wallet/transfer?direction=to-trading&asset=native");
  expect(screen.getByRole("combobox")).toHaveValue("native");
});

describe("sends while the exchange has closed them", () => {
  it.each([SEND_TO_WALLET.closedBefore, SEND_TO_WALLET.stoppedBefore])("says before the wallet opens that sends are closed (%s)", async message => {
    withdrawMutate.mockRejectedValueOnce(new VenueError({ kind: "invalid", reason: "withdrawal_preflight_closed", message }));
    render("/wallet/send");
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(message).toMatch(/nothing was sent/i);
    expect(message).not.toMatch(/amount|balance/i);
  });
  it("does not blame the amount when the exchange closed sends after the signature", async () => {
    withdrawMutate.mockResolvedValueOnce({ state: "refused", closed: true });
    render("/wallet/send");
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(await screen.findByText(SEND_TO_WALLET.closed)).toBeVisible();
    expect(screen.queryByText(TRANSFER_PROGRESS.refused)).not.toBeInTheDocument();
  });
  it("keeps the reason on the saved request", () => {
    const common = { asset: "native", amount: "5", decimals: 0, ticker: "Unit", state: "refused", seq: null };
    savedRequests = [{ ...common, nonce: 3, why: "closed" }, { ...common, nonce: 4, why: "number" }];
    render("/wallet/send");
    expect(screen.getByText(SEND_TO_WALLET.closed)).toBeVisible();
    expect(screen.getByText(SEND_TO_WALLET.oldNumber)).toBeVisible();
    expect(screen.queryByText(SEND_TO_WALLET.refused)).not.toBeInTheDocument();
  });
});

describe("an earlier send of the same coin with no clear reply", () => {
  const unclear = { nonce: 17, asset: "native", amount: "1000000000000", decimals: 12, ticker: "Unit", state: "pending", seq: null };
  it("asks the user to check it before another amount goes out", async () => {
    savedRequests = [unclear];
    withdrawMutate.mockResolvedValue({ state: "requested", seq: 8 });
    render("/wallet/send");
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(withdrawMutate).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(SEND_TO_WALLET.checkFirst);
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.checkedFirst }));
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(withdrawMutate).toHaveBeenCalledOnce();
  });
  it("asks again after the coin changes, and does not ask for another coin or a clear reply", async () => {
    funds = [nativeFunds, localFunds];
    savedRequests = [unclear, { ...unclear, nonce: 18, asset: "local:7", state: "requested", seq: 4 as never }];
    withdrawMutate.mockResolvedValue({ state: "unknown" });
    render("/wallet/send");
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.checkedFirst }));
    await userEvent.selectOptions(screen.getByRole("combobox"), "local:7");
    expect(screen.queryByRole("checkbox", { name: SEND_TO_WALLET.checkedFirst })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox"), "native");
    await userEvent.clear(screen.getByPlaceholderText("0.00"));
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(withdrawMutate).not.toHaveBeenCalled();
    await userEvent.selectOptions(screen.getByRole("combobox"), "local:7");
    await userEvent.clear(screen.getByPlaceholderText("0.00"));
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(withdrawMutate).toHaveBeenCalledWith(expect.objectContaining({ asset: "local:7" }));
  });
});

describe("what a tick covers", () => {
  const unclear = { nonce: 17, asset: "native", amount: "1000000000000", decimals: 12, ticker: "Unit", state: "pending", seq: null };
  it("sends the numbers the user looked up, and drops the tick when another unclear send appears", async () => {
    savedRequests = [unclear]; withdrawMutate.mockResolvedValue({ state: "requested", seq: 8 });
    const view = render("/wallet/send");
    await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.checkedFirst }));
    savedRequests = [unclear, { ...unclear, nonce: 18, amount: "7" }];
    view.rerender(<MemoryRouter initialEntries={["/wallet/send"]}><Transfer /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(withdrawMutate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.checkedFirst }));
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(withdrawMutate).toHaveBeenCalledWith(expect.objectContaining({ checked: [17, 18] }));
  });
  it("says that nothing was sent when the exchange closes before the second try", async () => {
    withdrawMutate.mockImplementationOnce(async ({ onProgress }) => {
      onProgress("request"); onProgress("preparing");
      throw new VenueError({ kind: "invalid", reason: "withdrawal_preflight_closed", message: SEND_TO_WALLET.closedBefore });
    });
    render("/wallet/send"); await typeAmount("2");
    await userEvent.click(screen.getByRole("button", { name: M.confirm }));
    expect(await screen.findByRole("alert")).toHaveTextContent(SEND_TO_WALLET.closedBefore);
  });
});

describe("a damaged list of saved sends", () => {
  it("reads the list again when another tab already repaired it", async () => {
    savedFailed = true; resetSaved.mockRejectedValueOnce(Error(SEND_TO_WALLET.changed)); retrySaved.mockResolvedValueOnce(true);
    render("/wallet/send");
    await userEvent.click(screen.getByText(SEND_TO_WALLET.resetTitle));
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.resetChecked }));
    await userEvent.click(screen.getByRole("button", { name: SEND_TO_WALLET.reset }));
    expect(retrySaved).toHaveBeenCalledOnce();
    expect(screen.queryByText(SEND_TO_WALLET.resetFailed)).not.toBeInTheDocument();
  });
  it("drops the tick when the wallet changes, and says when the new list is ready", async () => {
    savedFailed = true; resetSaved.mockImplementation(async () => { savedFailed = false; });
    const view = render("/wallet/send");
    await userEvent.click(screen.getByText(SEND_TO_WALLET.resetTitle));
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.resetChecked }));
    addresses = { ...addresses, mainAddress: "5Other" }; fundingWallet = { address: "5Other" };
    view.rerender(<MemoryRouter initialEntries={["/wallet/send"]}><Transfer /></MemoryRouter>);
    expect(screen.getByRole("checkbox", { name: SEND_TO_WALLET.resetChecked })).not.toBeChecked();
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.resetChecked }));
    await userEvent.click(screen.getByRole("button", { name: SEND_TO_WALLET.reset }));
    expect(await screen.findByText(SEND_TO_WALLET.resetDone)).toHaveAttribute("role", "status");
    expect(screen.getByRole("combobox")).toHaveFocus();
  });
  it("can be started again only after the user confirms a check", async () => {
    savedFailed = true;
    render("/wallet/send");
    await userEvent.click(screen.getByText(SEND_TO_WALLET.resetTitle));
    const reset = screen.getByRole("button", { name: SEND_TO_WALLET.reset });
    expect(reset).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.resetChecked }));
    await userEvent.click(reset);
    expect(resetSaved).toHaveBeenCalledOnce();
  });
  it("says so when the list could not be started again", async () => {
    savedFailed = true; resetSaved.mockRejectedValueOnce(Error("private detail"));
    render("/wallet/send");
    await userEvent.click(screen.getByText(SEND_TO_WALLET.resetTitle));
    await userEvent.click(screen.getByRole("checkbox", { name: SEND_TO_WALLET.resetChecked }));
    await userEvent.click(screen.getByRole("button", { name: SEND_TO_WALLET.reset }));
    expect(await screen.findByText(SEND_TO_WALLET.resetFailed)).toBeVisible();
    expect(document.body).not.toHaveTextContent("private detail");
  });
});

it.each(["/wallet/send", "/wallet/transfer?direction=to-trading"])("allows Max to wrap before squeezing the amount at %s", async path => {
  render(path);
  const input = screen.getByPlaceholderText("0.00");
  const max = screen.getByRole("button", { name: M.max });
  await typeAmount("1..2");
  expect(input).toHaveFocus();
  expect(input).toHaveValue("1..2");
  expect(input).toHaveAccessibleDescription(expect.stringContaining(screen.getByRole("alert").textContent!));
  expect.soft(max.parentElement).toBe(input.parentElement);
  expect.soft(input.parentElement).toHaveClass("flex-wrap");
  expect.soft(input).toHaveClass("flex-[1_1_10rem]", "min-w-0");
  await userEvent.tab();
  expect(max).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(input).not.toHaveAttribute("aria-invalid", "true");
  expect(withdrawMutate).not.toHaveBeenCalled();
  expect(depositMutate).not.toHaveBeenCalled();
});
