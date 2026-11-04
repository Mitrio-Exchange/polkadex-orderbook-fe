import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DeviceSetup } from "./DeviceSetup";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";

const markets = [{
  id: "native-local:7", name: "PDEX/USDT",
  baseAsset: { id: "native", ticker: "PDEX", decimal: 12 },
  quoteAsset: { id: "local:7", ticker: "USDT", decimal: 6 },
}] as never;
const facts = {
  block: 1000, dailyWindow: 7200, blockTimeMs: 12000,
  registered: false, sponsorEligible: true, deposit: "1500000000000",
};
const open = (props = {}) => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  const estimate = vi.fn().mockResolvedValue("1000000000");
  render(<DeviceSetup markets={markets} facts={facts} sponsorEnabled={true}
    native={{ symbol: "PDEX", decimals: 12 }} onConfirm={confirm} onEstimate={estimate}
    onBack={vi.fn()} {...props} />);
  return { confirm, estimate };
};

describe("approved device limits", () => {
  it("shows the permissions before any wallet request and submits exactly the reviewed scope", async () => {
    const { confirm } = open();
    expect(screen.getByText(T.walletControl)).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    const review = screen.getByRole("region", { name: T.reviewTitle });
    expect(within(review).getByText("PDEX/USDT")).toBeInTheDocument();
    expect(within(review).getByText("1,000 USDT")).toBeInTheDocument();
    expect(within(review).getByText("5,000 USDT")).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    await userEvent.click(within(review).getByRole("button", { name: T.confirm }));
    expect(confirm).toHaveBeenCalledWith({
      mode: "sponsored",
      scope: { markets: ["native_local:7"], max_order_notional: "1000000000", daily_notional: "5000000000", expires_at: 649000 },
    });
  });

  it("keeps direct setup available and shows its fee and held funds before approval", async () => {
    const { confirm, estimate } = open({ sponsorEnabled: false });
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    expect(estimate).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("0.001 PDEX")).toBeInTheDocument();
    expect(screen.getByText("1.5 PDEX")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.confirm }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ mode: "direct", scope: expect.objectContaining({ markets: ["native_local:7"] }) }));
  });

  it("blocks invalid limits and never creates an unrestricted scope when markets are absent", async () => {
    const { confirm } = open({ markets: [] });
    expect(screen.getByRole("button", { name: T.review })).toBeDisabled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("does not silently switch to a paid request after sponsor refusal", async () => {
    const confirm = vi.fn().mockRejectedValue({ kind: "rate_limited", reason: "rate_limited" });
    open({ onConfirm: confirm });
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    await userEvent.click(screen.getByRole("button", { name: T.confirm }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.errors.rate_limited);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0].mode).toBe("sponsored");
  });

  it("checks an uncertain setup without asking for another registration", async () => {
    const confirm = vi.fn().mockRejectedValueOnce({ kind: "network", reason: "setup_pending" }).mockResolvedValue(undefined);
    open({ onConfirm: confirm });
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    await userEvent.click(screen.getByRole("button", { name: T.confirm }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
    expect(screen.queryByRole("button", { name: T.confirm })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(confirm).toHaveBeenLastCalledWith(expect.objectContaining({ checkOnly: true, mode: "sponsored" }));
  });
});
