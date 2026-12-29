import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { bridgeCosts } from "@/lib/bridge/feeBreakdown";
import { BRIDGE } from "@/copy/bridge";
import { BridgeFees, feeDescription } from "./BridgeFees";

const show = (amount: number, relayerFeeRate: number) => {
  const costs = bridgeCosts({ amount, relayerFeeRate, assetTicker: "ETH", sourceNativeTicker: "ETH",
    minPdexForGas: 1, pdexBalance: 2, autoGasEnabled: false });
  render(<><BridgeFees summaryId="s" costs={costs} assetTicker="ETH" sourceNativeTicker="ETH" />
    <button aria-describedby={feeDescription("s", costs)}>Send</button></>);
  return feeDescription("s", costs).split(" ");
};

// The bridge takes nothing today (#413). A fee that is taken must still show, and never as zero.
it("shows a fee that is taken, apart from the receipt, and says it at Send", () => {
  show(1, 0.0012);
  const taken = screen.getByRole("group", { name: "Taken from the amount" });
  expect(taken).toHaveTextContent("0.0012 ETH");
  expect(taken).not.toHaveTextContent("You receive");
  expect(screen.getByRole("button")).toHaveAccessibleDescription(/Bridge fee.*0[.]0012 ETH.*You receive 0[.]9988 ETH/);
});

it("never rounds a small fee that is taken down to zero", () => {
  show(0.0000001, 0.0012);
  expect(within(screen.getByRole("group", { name: "Taken from the amount" })).getByText("less than 0.000001 ETH")).toBeVisible();
});

it("points only at text that is there when nothing is taken", () => {
  for (const id of show(1, 0)) expect(document.getElementById(id), id).not.toBeNull();
  expect(screen.getByRole("button")).toHaveAccessibleDescription(/You receive 1 ETH/);
});

it("keeps the payer, fee review and unquoted cost as readable as the receipt", () => {
  show(1, 0);
  for (const label of ["Paid from your wallet", BRIDGE.feeReview, BRIDGE.extraFee("ETH")]) {
    expect.soft(screen.getByText(label)).toHaveClass("text-xs");
  }
});
