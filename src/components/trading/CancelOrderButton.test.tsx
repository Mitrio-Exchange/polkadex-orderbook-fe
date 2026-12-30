import { refusal, rejection, VenueError } from "@/venue/errors";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CancelOrderButton } from "./CancelOrderButton";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { tradingKeyMessage } from "@/lib/account/signingGate";

/*
 * This file exists because I claimed cancel worked and it did not.
 *
 * It shipped with 33 passing assertions and was disabled in the browser the
 * entire time: an order's `market` field is the market OBJECT, every one of
 * those assertions fed the eligibility check a STRING, and the check quietly
 * reported "could not identify this order's market".
 *
 * So these tests use the real object, drive the real component, and assert what
 * a user can actually see and click. The mutation is the only thing mocked -
 * it signs with a keyring against a chain.
 */

const mutateAsync = vi.fn();
let isPending = false;

vi.mock("@orderbook/core/hooks", () => ({
  useCancelOrder: () => ({ mutateAsync, isPending }),
}));

/*
 * The signing gate's two dependencies.
 *
 * `addresses` and `pair` are let-bound and read inside the factory so each test
 * can pose a different account without re-mocking the module. Default is an
 * unlocked trading account, the one account that can sign a venue request, so a
 * test that does not say otherwise is testing the cancel and not the gate.
 */
let addresses: { mainAddress: string; tradeAddress: string } = {
  mainAddress: "5Main",
  tradeAddress: "5Trade",
};
let pair: { isLocked: boolean; unlock: (p: string) => void } | undefined;

/*
 * `keyringThrows` reproduces what the REAL keyring does for a missing key:
 * @polkadot/ui-keyring throws "Unable to retrieve keypair". The provider's type
 * says it returns undefined, and this mock used to believe the type, which is
 * why the missing-key test below passed while the real page crashed.
 */
let keyringThrows = false;

vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({
    wallet: {
      getPair: (address: string) => {
        if (keyringThrows) throw new Error(`Unable to retrieve keypair '${address}'`);
        return pair;
      },
    },
  }),
}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: addresses }),
}));

// The exact shape from the crash report, all twelve keys.
const MARKET_OBJECT = {
  id: "PDEX-2",
  name: "PDEX/USDT",
  baseAsset: { id: "PDEX", ticker: "PDEX" },
  quoteAsset: { id: "2", ticker: "USDT" },
  minPrice: "0.01",
  minQty: "0.001",
  basePrecision: 8,
  quotePrecision: 8,
  maxVolume: "1000000",
  minVolume: "0.1",
  price_tick_size: "0.01",
  qty_step_size: "0.001",
};

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue("0xabc");
  isPending = false;
  addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
  pair = { isLocked: false, unlock: vi.fn() };
  keyringThrows = false;
});

describe("CancelOrderButton - the regression that shipped", () => {
  it.each([
    ["invalid", /did not send.*storage/i],
    ["config", /could not read.*could not be confirmed.*waiting.*saved stop requests.*simple/i],
    ["network", /could not be confirmed.*waiting.*saved stop requests.*simple/i],
  ] as const)("gives safe recovery for cancellation storage failure (%s)", async (kind, guidance) => {
    mutateAsync.mockRejectedValueOnce(new VenueError({ kind, reason: "cancel_storage", message: "private diagnostic" }));
    render(<CancelOrderButton order={{ orderId: "61", market: "PDEX-2", status: "OPEN" }} />);
    const button = screen.getByRole("button", { name: "Cancel" });
    await userEvent.click(button);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(guidance);
    expect(button).toHaveAccessibleDescription(guidance);
    expect(alert).not.toHaveTextContent(/private diagnostic|clear.*data/i);
    if (kind !== "invalid") expect(alert).not.toHaveTextContent(/did not send|order cancelled/i);
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("IS ENABLED for a live order, given a market id", () => {
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "OPEN" }} />
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });

  it("sends the engine the id and the two assets, split from the market", async () => {
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "OPEN" }} />
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(mutateAsync).toHaveBeenCalledWith({
      orderId: "0xabc",
      base: "PDEX",
      quote: "2",
    });
  });

  it("distinguishes each Cancel control and keeps it touch sized", async () => {
    render(<>{["61", "62"].map(orderId =>
      <CancelOrderButton key={orderId} order={{ orderId, market: "PDEX-2", status: "OPEN" }} />
    )}</>);
    const buttons = screen.getAllByRole("button", { name: "Cancel" });
    expect(buttons).toHaveLength(2);
    for (const [i, button] of buttons.entries()) {
      expect.soft(button).toHaveAccessibleDescription(new RegExp("order " + (61 + i), "i"));
      expect.soft(button).toHaveClass("min-w-[44px]", "min-h-[44px]");
    }
    await userEvent.tab();
    await userEvent.tab();
    expect(buttons[1]).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ orderId: "62" }));
  });

  it("is DISABLED when handed the market object, and says why", () => {
    // The exact bug. The component's contract is a market id; a caller that
    // passes the raw object gets a disabled button with a readable reason
    // rather than a request sent to a market nobody identified.
    render(
      <CancelOrderButton
        order={{ orderId: "0xabc", market: MARKET_OBJECT as never, status: "OPEN" }}
      />
    );
    const button = screen.getByRole("button", { name: "Cancel" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", expect.stringMatching(/market.*check/i));
  });

  it("is disabled for a filled order, and names the status", () => {
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "FILLED" }} />
    );
    const button = screen.getByRole("button", { name: "Cancel" });
    expect(button).toBeDisabled();
    expect(button.getAttribute("title")?.toLowerCase()).toContain("filled");
  });

  it("does not fire the mutation when disabled", async () => {
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "FILLED" }} />
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("Order not found on the engine"), /could not be confirmed.*check.*waiting/i],
    [refusal(429, { error: "private" }, "DELETE /v1/orders/61"), /could not be confirmed.*check.*waiting/i],
    [refusal(429, { reason: "rate_limited", error: "private" }, "DELETE /v1/orders/61"), /busy|asked us to wait/i],
    [refusal(403, { reason: "scope_expired", error: "that main account has not registered" }, "DELETE /v1/orders/61"), /could not be confirmed/i],
    [refusal(403, { reason: "scope_expired", error: "private" }, "DELETE /v1/orders/61"), /time limit.*check.*access/i],
    [refusal(403, { reason: "wrong_account", error: "private" }, "DELETE /v1/orders/61"), /wrong wallet.*check/i],
    [rejection("ProxyExpired", "DELETE /v1/orders/61"), /time limit.*check.*access/i],
    [rejection("NotOrderOwner", "DELETE /v1/orders/61"), /another wallet.*check/i],
    [rejection("OrderNotFound", "DELETE /v1/orders/61"), /could not find.*check.*history/i],
  ] as const)("shows the next step for a single cancellation failure %s", async (error, expected) => {
    mutateAsync.mockRejectedValueOnce(error);
    render(<CancelOrderButton order={{ orderId: "61", market: "PDEX-2", status: "OPEN" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(expected);
    expect(alert).not.toHaveTextContent(error.message);
    const button = screen.getByRole("button", { name: "Cancel" });
    expect(button).toHaveAccessibleDescription(expect.stringContaining(alert.textContent!));
    expect(button).toHaveAccessibleDescription(/order 61/i);
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("never claims the order is gone when the failure is unrecognisable", async () => {
    mutateAsync.mockRejectedValueOnce(undefined);
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "OPEN" }} />
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/could not be confirmed/i);
    expect(alert).toHaveTextContent(/waiting orders/i);
  });

  it("says it is working while in flight", () => {
    isPending = true;
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "OPEN" }} />
    );
    const button = screen.getByRole("button", { name: /Cancelling/ });
    expect.soft(button).toHaveAccessibleDescription(/order 0xabc/i);
    expect.soft(button).toHaveAttribute("aria-busy", "true");
    // Disabled while pending, so a second click cannot send a second cancel.
    expect(button).toBeDisabled();
  });
});

describe("the unlock gate", () => {
  /*
    `market` is a STRING here, and that is not incidental.

    `cancelEligibility` calls `splitMarket(order.market)` and disables the
    button when it cannot split it. In the app, History and Trade both pass
    `marketId(o.market) ?? o.symbol` - already resolved to a string - and this
    fixture has to match that or it is testing a different component.

    My first version of it used MARKET_OBJECT, which is precisely the shape
    the "renders nothing for an unrenderable market" test above uses to assert
    the button is DISABLED. Every gate test then clicked a disabled button, and
    eight of them failed for one reason that had nothing to do with the gate.
  */
  const OPEN_ORDER = {
    orderId: "0xabc",
    status: "OPEN",
    market: "PDEX-2",
  } as any;

  it("the fixture is actually cancellable", () => {
    // PROVE THE FIXTURE. Every test below assumes this button can be clicked.
    // When that assumption broke, it surfaced as eight unrelated-looking
    // failures rather than one obvious one. This makes it one again.
    render(<CancelOrderButton order={OPEN_ORDER} />);
    expect(screen.getByRole("button", { name: /cancel/i })).toBeEnabled();
  });

  it("refuses an account with no trading key, says why, and asks for no password", async () => {
    /*
      The extension signs no venue request, so with no separate trading account
      there is nothing that could sign this cancel. A password box would ask for
      something the user never set; sending the cancel would fail later.

      `pair` is left locked on purpose: no unlock would make this write possible.
    */
    addresses = { mainAddress: "5Main", tradeAddress: "" };
    pair = { isLocked: true, unlock: vi.fn() };

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(tradingKeyMessage());
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("treats a trade address equal to the main address as no trading key", async () => {
    addresses = { mainAddress: "5Main", tradeAddress: "5Main" };
    pair = { isLocked: true, unlock: vi.fn() };

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(screen.getByRole("alert").textContent).toBe(tradingKeyMessage());
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("cancels immediately when a local account is already unlocked", async () => {
    addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
    pair = { isLocked: false, unlock: vi.fn() };

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(mutateAsync).toHaveBeenCalledOnce();
  });

  it("holds the cancel, then RESUMES it after a successful unlock", async () => {
    /*
      The whole reason the gate holds a closure. Without resumption the user
      unlocks, watches the modal close, and reasonably believes the order is
      cancelled. It would not be - and they would find out when it filled.
    */
    addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
    let locked = true;
    pair = {
      get isLocked() {
        return locked;
      },
      unlock: (password: string) => {
        if (password !== "hunter2") throw new Error("bad password");
        locked = false;
      },
    } as any;

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    // Held, not sent.
    expect(mutateAsync).not.toHaveBeenCalled();

    const box = await screen.findByLabelText(/password/i);
    await userEvent.type(box, "hunter2");
    await userEvent.click(screen.getByRole("button", { name: /unlock/i }));

    // Resumed, with the order the user originally clicked.
    await vi.waitFor(() => expect(mutateAsync).toHaveBeenCalledOnce());
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: "0xabc" })
    );
  });

  it("says what the unlock is for", async () => {
    // An unexplained password box mid-cancel reads like phishing.
    addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
    pair = { isLocked: true, unlock: vi.fn(() => { throw new Error("no"); }) };

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(await screen.findByText(/cancel this order/i)).toBeTruthy();
  });

  it("DISCARDS the held cancel when the prompt is dismissed", async () => {
    // Closing a password prompt means no. A write that fired later, unprompted,
    // would be the worst possible reading of that.
    addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
    pair = { isLocked: true, unlock: vi.fn(() => { throw new Error("no"); }) };

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    await screen.findByLabelText(/password/i);

    // "Not now", specifically. A /cancel/ matcher here would be ambiguous in
    // exactly the way the button's old label was - it would also match the
    // trigger button behind the modal.
    await userEvent.click(screen.getByRole("button", { name: /not now/i }));

    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("blocks with a connect message when there is no wallet at all", async () => {
    addresses = { mainAddress: "", tradeAddress: "" };

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(screen.getByRole("alert").textContent).toContain("Connect a wallet");
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("blocks rather than proceeding when the keypair is missing", async () => {
    // The profile says a trading account exists; the keyring has no pair for
    // it. Proceeding would run straight into the throw the gate exists to stop.
    addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
    pair = undefined;

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    /*
      Asserted against the SOURCE of the sentence, not a fragment of it.

      This test has now broken twice for the same reason. The first time I
      replaced a literal with a shorter literal and called it "asserting the
      meaning" - which was not a fix, it was the same coupling with fewer
      characters. Rewording the copy broke it again immediately.

      A copy change is not a behaviour change, and a test that fails on one is
      lying about what went wrong. So this imports the exact string the
      component will render. Now the copy has one home, and any rewording is
      consistent everywhere by construction.
    */
    const alert = screen.getByRole("alert").textContent ?? "";
    expect(alert).toBe(keyElsewhereMessage());
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("renders and blocks, not crashes, when the keyring THROWS for the key", async () => {
    /*
      What the real keyring does when the trading account was created in
      another browser. The gate read the pair during render, so this threw out
      of render and took the Trade page down with it, instead of showing the
      message above.
    */
    addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
    keyringThrows = true;

    render(<CancelOrderButton order={OPEN_ORDER} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(screen.getByRole("alert").textContent).toBe(keyElsewhereMessage());
    expect(mutateAsync).not.toHaveBeenCalled();
  });
});

it("keeps a live cancel action in the text colour through hover", () => {
  render(<CancelOrderButton order={{ orderId: "61", market: "PDEX-2", status: "OPEN" }} />);
  const button = screen.getByRole("button");
  expect(button).toBeEnabled();
  expect.soft(button).toHaveClass("text-text", "underline");
  expect.soft(button).not.toHaveClass("hover:text-failure");
});
