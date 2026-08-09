import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CancelOrderButton } from "./CancelOrderButton";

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
});

describe("CancelOrderButton - the regression that shipped", () => {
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
    expect(button).toHaveAttribute("title", expect.stringContaining("market"));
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

  it("shows the engine's own words when the cancel fails", async () => {
    // Rule 5. After a failed cancel the user's question is whether the order is
    // still live, and the engine's reason is the only thing that answers it.
    mutateAsync.mockRejectedValueOnce(new Error("Order not found on the engine"));
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "OPEN" }} />
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Order not found on the engine"
    );
  });

  it("never claims the order is gone when the failure is unrecognisable", async () => {
    mutateAsync.mockRejectedValueOnce(undefined);
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "OPEN" }} />
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/could not be confirmed/i);
    expect(alert).toHaveTextContent(/open orders/i);
  });

  it("says it is working while in flight", () => {
    isPending = true;
    render(
      <CancelOrderButton order={{ orderId: "0xabc", market: "PDEX-2", status: "OPEN" }} />
    );
    const button = screen.getByRole("button", { name: /Cancelling/ });
    // Disabled while pending, so a second click cannot send a second cancel.
    expect(button).toBeDisabled();
  });
});
