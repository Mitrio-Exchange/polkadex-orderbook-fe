import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DeviceSetup } from "./DeviceSetup";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { MAX_SCOPE_MARKETS } from "@/lib/account/deviceScope";

const usdt = { id: "local:7", ticker: "USDT", decimal: 6 };
const usdc = { id: "local:8", ticker: "USDC", decimal: 6 };
const pdex = { id: "native", ticker: "PDEX", decimal: 12 };
const dot = { id: "local:2", ticker: "DOT", decimal: 10 };
const markets = [
  { id: "native-local:7", name: "PDEX/USDT", baseAsset: pdex, quoteAsset: usdt },
  { id: "local:2-local:7", name: "DOT/USDT", baseAsset: dot, quoteAsset: usdt },
  { id: "native-local:8", name: "PDEX/USDC", baseAsset: pdex, quoteAsset: usdc },
] as never;
const facts = {
  block: 1000, dailyWindow: 7200, blockTimeMs: 12000,
  registered: false, sponsorEligible: true, deposit: "1500000000000",
};
const USDT_SCOPE = {
  markets: ["native_local:7", "local:2_local:7"], max_order_notional: "1000000000",
  daily_notional: "5000000000", expires_at: 649000,
};
const open = (props = {}) => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  const estimate = vi.fn().mockResolvedValue("1000000000");
  render(<DeviceSetup markets={markets} facts={facts} sponsorEnabled={true} quote="local:7"
    native={{ symbol: "PDEX", decimals: 12 }} onConfirm={confirm} onEstimate={estimate}
    onBack={vi.fn()} {...props} />);
  return { confirm, estimate };
};

/*
  Story A3: a first visit sees ONE review screen in plain words, with one main
  button. The limits form is behind "Change limits".
*/
describe("the one setup screen", () => {
  it.each([{ dailyWindow: 0 }, { block: -1 }, { block: Number.MAX_SAFE_INTEGER }])(
    "explains unavailable network timing before wallet setup with %j", async change => {
      const { confirm, estimate } = open({ facts: { ...facts, ...change }, sponsorEnabled: false });
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(/network/i);
      expect(alert).toHaveTextContent(T.networkTiming);
      expect(alert).not.toHaveTextContent(T.invalid);
      expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
      expect(estimate).not.toHaveBeenCalled();
      expect(confirm).not.toHaveBeenCalled();
    }
  );

  it("asks for refreshed market details when coin precision is unknown", async () => {
    const { confirm, estimate } = open({ sponsorEnabled: false, markets: [
      { id: "native-local:7", baseAsset: pdex, quoteAsset: { ...usdt, decimal: -1 } },
    ] });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/market/i);
    expect(alert).toHaveTextContent(T.marketDetails);
    expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
    expect(estimate).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each(["0.0000001", "340282366920938463463374607431769"])(
    "explains precision or size for %s and lets the user correct it before signing", async value => {
      const { confirm } = open();
      await userEvent.click(await screen.findByRole("button", { name: S.changeLimits }));
      const input = screen.getByLabelText(/Most per trade/);
      await userEvent.clear(input);
      await userEvent.type(input, value);
      await userEvent.click(screen.getByRole("button", { name: T.review }));
      expect(await screen.findByRole("alert")).toHaveTextContent(/smallest unit/i);
      expect(screen.getByRole("alert")).toHaveTextContent(T.limitSize);
      expect(input).toHaveValue(value);
      expect(confirm).not.toHaveBeenCalled();
      await userEvent.clear(input);
      await userEvent.type(input, "12.000001");
      await userEvent.click(screen.getByRole("button", { name: T.review }));
      expect(screen.queryByRole("alert")).toBeNull();
      await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
      expect(confirm).toHaveBeenCalledOnce();
      expect(confirm.mock.calls[0][0].scope.max_order_notional).toBe("12000001");
    }
  );

  it("keeps unexpected setup errors out of the wallet review", async () => {
    const { confirm } = open({ facts: { ...facts, get block() { throw new Error("internal detail"); } } });
    expect(await screen.findByRole("alert")).toHaveTextContent(T.invalid);
    expect(screen.queryByText(/internal detail/)).toBeNull();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("leaves focus with the user if they move away during the fee estimate", async () => {
    let finish!: (value: string) => void;
    const estimate = vi.fn().mockResolvedValueOnce("1000").mockImplementationOnce(() => new Promise<string>(resolve => { finish = resolve; }));
    render(<button>Close</button>);
    open({ sponsorEnabled: false, onEstimate: estimate });
    await screen.findByRole("region", { name: S.title });
    await userEvent.click(screen.getByRole("button", { name: S.changeLimits }));
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    const close = screen.getByRole("button", { name: "Close" });
    close.focus();
    finish("1000");
    await screen.findByRole("region", { name: S.title });
    expect(close).toHaveFocus();
  });

  it("moves keyboard focus to the coin selector when changing device limits", async () => {
    const user = userEvent.setup();
    const { confirm } = open();
    const change = await screen.findByRole("button", { name: S.changeLimits });
    expect.soft(change).toHaveClass("text-text", "underline", "trade-focus");
    change.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("combobox")).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText(/Most per trade/)).toHaveFocus();
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each([true, false])("returns focus to the updated review heading without signing (sponsor %s)", async sponsorEnabled => {
    const user = userEvent.setup();
    const { confirm } = open({ sponsorEnabled });
    await screen.findByRole("region", { name: S.title });
    await user.click(screen.getByRole("button", { name: S.changeLimits }));
    const review = screen.getByRole("button", { name: T.review });
    review.focus();
    await user.keyboard("{Enter}");
    const region = await screen.findByRole("region", { name: S.title });
    expect(within(region).getByRole("heading", { name: S.title })).toHaveFocus();
    await user.tab();
    expect(within(region).getByText(T.details)).toHaveFocus();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("names the payer and the same network height used by device access", async () => {
    const { confirm } = open();
    const review = await screen.findByRole("region", { name: S.title });
    await userEvent.click(within(review).getByText(T.details));
    expect(within(review).getByText(/access ends at network height/i)).toHaveTextContent("649,000");
    await userEvent.click(screen.getByRole("button", { name: S.changeLimits }));
    expect(screen.getByRole("radio", { name: /ask the exchange to pay/i })).toBeChecked();
    expect(screen.getByRole("radio", { name: T.direct })).not.toBeChecked();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("explains an unmet payment rule without guessing a low balance", async () => {
    const { confirm } = open({ facts: { ...facts, sponsorEligible: false } });
    const review = await screen.findByRole("region", { name: S.title });
    await userEvent.click(within(review).getByRole("button", { name: S.changeLimits }));
    expect(screen.getByText(T.notEligible)).toHaveTextContent(/balance rule.*pay from your wallet/i);
    expect(screen.queryByRole("radio", { name: T.sponsored })).toBeNull();
    expect(screen.getByRole("radio", { name: T.direct })).toBeChecked();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("states D7's limits in the market's coin and confirms every market priced in it", async () => {
    const { confirm } = open();
    const review = await screen.findByRole("region", { name: S.title });
    expect(within(review).getByText(S.markets("USDT"))).toBeInTheDocument();
    // Review of sprint 4: the scope is the list of today, so the screen says later markets are not in it.
    expect(within(review).getByText(S.laterMarkets)).toBeInTheDocument();
    expect(within(review).getByText(S.perTrade("1,000", "USDT"))).toBeInTheDocument();
    expect(within(review).getByText(S.rolling("5,000", "USDT", "24"))).toBeInTheDocument();
    expect(within(review).getByText(S.lifetime("90"))).toBeInTheDocument();
    expect(within(review).getByText(S.noSend)).toBeInTheDocument();
    expect(within(review).getByText(S.wePay)).toBeInTheDocument();
    // One main button; the form is not on this screen.
    expect(screen.queryByLabelText(/Most per trade/)).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    await userEvent.click(within(review).getByRole("button", { name: S.confirm }));
    expect(confirm).toHaveBeenCalledWith({ mode: "sponsored", scope: USDT_SCOPE });
  });

  it("uses the coin of the market the user came from, not the first one listed", async () => {
    const { confirm } = open({ quote: "local:8" });
    const review = await screen.findByRole("region", { name: S.title });
    expect(within(review).getByText(S.markets("USDC"))).toBeInTheDocument();
    expect(within(review).getByText(S.perTrade("1,000", "USDC"))).toBeInTheDocument();
    await userEvent.click(within(review).getByRole("button", { name: S.confirm }));
    expect(confirm.mock.calls[0][0].scope.markets).toEqual(["native_local:8"]);
  });

  it("has the wallet pay when sponsored setup is off, and shows its fee and held funds first", async () => {
    const { confirm, estimate } = open({ sponsorEnabled: false });
    const review = await screen.findByRole("region", { name: S.title });
    expect(estimate).toHaveBeenCalledTimes(1);
    expect(within(review).getByText(S.walletPays("0.001", "PDEX"))).toBeInTheDocument();
    expect(within(review).getByText(S.held("1.5", "PDEX"))).toBeInTheDocument();
    expect(within(review).queryByText(S.wePay)).not.toBeInTheDocument();
    await userEvent.click(within(review).getByRole("button", { name: S.confirm }));
    expect(confirm).toHaveBeenCalledWith({ mode: "direct", scope: USDT_SCOPE });
  });

  it("has the wallet pay when this wallet does not qualify for sponsored setup", async () => {
    open({ facts: { ...facts, sponsorEligible: false } });
    const review = await screen.findByRole("region", { name: S.title });
    expect(within(review).getByText(S.walletPays("0.001", "PDEX"))).toBeInTheDocument();
  });

  it("offers no confirm until the fee is known, and lets the user check it again", async () => {
    const estimate = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("1000000000");
    const { confirm } = open({ sponsorEnabled: false, onEstimate: estimate });
    expect(await screen.findByRole("alert")).toHaveTextContent(S.feeFailed);
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
    for (const name of [S.tryAgain, T.back]) {
      expect(screen.getByRole("button", { name })).toHaveClass("min-h-[44px]", "min-w-[44px]");
    }
    await userEvent.click(screen.getByRole("button", { name: S.tryAgain }));
    expect(await screen.findByRole("button", { name: S.confirm })).toBeEnabled();
    expect(screen.getByRole("heading", { name: S.title })).toHaveFocus();
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each([
    ["the market's coin is not known", { quote: null }, S.unknownQuote],
    ["no market uses that coin", { quote: "local:9" }, S.unknownQuote],
    ["no markets are loaded", { markets: [] }, S.noMarkets],
  ])("says so and offers no confirm when %s, never an empty or guessed list", async (_case, props, message) => {
    const { confirm, estimate } = open(props);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    expect(estimate).not.toHaveBeenCalled();
  });

  it("refuses a coin with more markets than one setup can list, rather than cutting the list", async () => {
    const many = Array.from({ length: MAX_SCOPE_MARKETS + 1 }, (_, i) => ({
      id: `local:${i + 10}-local:7`, name: `X${i}/USDT`, baseAsset: dot, quoteAsset: usdt,
    }));
    const { confirm } = open({ markets: many });
    expect(await screen.findByRole("alert")).toHaveTextContent(S.tooMany);
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("says there are too many markets when the form's coin has more than one setup can list", async () => {
    // Review of sprint 4 (low): the form said "use an amount above zero" for this.
    const many = Array.from({ length: MAX_SCOPE_MARKETS + 1 }, (_, i) => ({
      id: `local:${i + 10}-local:7`, name: `X${i}/USDT`, baseAsset: dot, quoteAsset: usdt,
    }));
    const { confirm } = open({ markets: many, quote: null });
    await userEvent.click(await screen.findByRole("button", { name: S.changeLimits }));
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    expect(screen.getByRole("alert")).toHaveTextContent(S.tooMany);
    expect(screen.queryByText(T.invalid)).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("opens today's limits form from Change limits, and the form's review keeps the coin's markets", async () => {
    const { confirm } = open();
    await userEvent.click(await screen.findByRole("button", { name: S.changeLimits }));
    const input = screen.getByLabelText(/Most per trade/);
    await userEvent.clear(input); await userEvent.type(input, "250");
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    const review = screen.getByRole("region", { name: S.title });
    expect(within(review).getByText(S.perTrade("250", "USDT"))).toBeInTheDocument();
    await userEvent.click(within(review).getByRole("button", { name: S.confirm }));
    expect(confirm).toHaveBeenCalledWith({ mode: "sponsored", scope: { ...USDT_SCOPE, max_order_notional: "250000000" } });
  });

  it("lets Change limits choose the coin when the market's coin is not known", async () => {
    const { confirm } = open({ quote: null });
    await userEvent.click(await screen.findByRole("button", { name: S.changeLimits }));
    await userEvent.selectOptions(screen.getByLabelText(S.quoteLabel), "local:8");
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    await userEvent.click(screen.getByRole("button", { name: S.confirm }));
    expect(confirm.mock.calls[0][0].scope.markets).toEqual(["native_local:8"]);
  });
});

describe("approved device limits", () => {
  it("does not silently switch to a paid request after sponsor refusal", async () => {
    const confirm = vi.fn().mockRejectedValue({ kind: "rate_limited", reason: "rate_limited" });
    open({ onConfirm: confirm });
    await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.errors.rate_limited);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0].mode).toBe("sponsored");
  });

  it("checks an uncertain setup without asking for another registration", async () => {
    const confirm = vi.fn().mockRejectedValueOnce({ kind: "network", reason: "setup_pending" }).mockResolvedValue(undefined);
    open({ onConfirm: confirm });
    await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.pending);
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(confirm).toHaveBeenLastCalledWith(expect.objectContaining({ checkOnly: true, mode: "sponsored" }));
  });

  it("offers no way on when the key has different access on the network", async () => {
    const confirm = vi.fn().mockRejectedValue({ kind: "invalid", reason: "setup_mismatch" });
    open({ onConfirm: confirm });
    await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.errors.setup_mismatch);
    expect(screen.getByRole("button", { name: S.confirm })).toBeDisabled();
    expect(screen.queryByRole("button", { name: S.changeLimits })).toBeNull();
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("blocks a second confirmation if setup storage fails during the first review", async () => {
    const confirm = vi.fn().mockRejectedValue({ kind: "config", reason: "setup_unreadable" });
    open({ onConfirm: confirm });
    await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
    expect(screen.getByRole("alert")).toHaveTextContent(T.savedUnreadable);
    expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
    expect(screen.queryByRole("button", { name: S.changeLimits })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(confirm).toHaveBeenLastCalledWith(expect.objectContaining({ checkOnly: true }));
  });

  it("stays check-only if a saved setup becomes unreadable during a check", async () => {
    const resume = { mode: "direct" as const, scope: USDT_SCOPE };
    const confirm = vi.fn().mockRejectedValue({ kind: "config", reason: "setup_unreadable", message: "private" });
    open({ resume, onConfirm: confirm });
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(screen.getByRole("alert")).toHaveTextContent(T.savedUnreadable);
    expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
    expect(screen.getByRole("button", { name: T.check })).toBeEnabled();
    expect(confirm).toHaveBeenCalledWith({ ...resume, checkOnly: true });
  });

  it("shows a saved setup's own limits and only checks it", async () => {
    const resume = { mode: "direct" as const, scope: { ...USDT_SCOPE, max_order_notional: "100000000" } };
    const { confirm, estimate } = open({ resume });
    const review = screen.getByRole("region", { name: S.title });
    expect(within(review).getByText(S.perTrade("100", "USDT"))).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(T.pending);
    expect(estimate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(confirm).toHaveBeenCalledWith({ ...resume, checkOnly: true });
  });
});
