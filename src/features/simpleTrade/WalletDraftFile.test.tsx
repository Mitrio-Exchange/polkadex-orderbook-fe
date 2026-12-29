import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter, MemoryRouter } from "react-router-dom";
import FileSaver from "file-saver";
import { describe, expect, it, vi } from "vitest";
import { TRADE_VIEW } from "@/copy/tradeView";
import { WalletDraftFile } from "./WalletDraftFile";

vi.mock("file-saver", () => ({ default: { saveAs: vi.fn() } }));
const venue = { genesisHash: "0x" + "12".repeat(32), venueId: 3, pallet: "Orderbook" };
const market = { id: "base-quote", baseAsset: { id: "base", name: "Base", ticker: "BASE", decimal: 12 },
  quoteAsset: { id: "quote", name: "Quote", ticker: "QUOTE", decimal: 6 } };
const file = { format: "orderbook-simple-draft-v1", ...venue, marketId: "base-quote", baseId: "base",
  quoteId: "quote", payId: "base", payDecimals: 12, side: "sell", amount: "123.000000000007" };
const open = async (typed = "12") => {
  const apply = vi.fn();
  render(<MemoryRouter><WalletDraftFile venue={venue} market={market} draft={{ side: "buy", typed }} onApply={apply} /></MemoryRouter>);
  await userEvent.click(screen.getByText("Move a draft to your wallet browser"));
  return apply;
};
const choose = (text: () => Promise<string>, size = 250) =>
  fireEvent.change(screen.getByLabelText("Open draft file"), { target: { files: [{ size, text }] } });

describe("restoring an unsigned draft", () => {
  it("opens only the release path and market from a draft on a hash-routed host", async () => {
    const original = window.location.href;
    try {
      window.history.replaceState(null, "", "/release/index.html?amount=123.45#/trading/base-quote?side=sell");
      render(<HashRouter><WalletDraftFile venue={venue} market={market} draft={{ side: "sell", typed: "123.45" }}
        onApply={vi.fn()} /></HashRouter>);
      await userEvent.click(screen.getByText("Move a draft to your wallet browser"));
      expect.soft(screen.getByText(TRADE_VIEW.file.title)).toHaveClass("text-text", "underline");
      const link = screen.getByRole("link", { name: /market link/i }) as HTMLAnchorElement;
      expect(link.href).toBe(window.location.origin + "/release/index.html#/trading/base-quote?view=simple");
      expect(link.target).toBe("_blank");
    } finally {
      window.history.replaceState(null, "", original);
    }
  });

  it("describes the draft action with its exact side, amount and coin", async () => {
    const apply = await open();
    choose(async () => JSON.stringify(file));
    const button = await screen.findByRole("button", { name: "Use this draft" });
    expect(button).toHaveAccessibleDescription("Sell " + file.amount + " BASE");
    expect(apply).not.toHaveBeenCalled();
  });

  it("moves keyboard focus to the restored status when the draft action disappears", async () => {
    const user = userEvent.setup();
    const apply = await open();
    choose(async () => JSON.stringify(file));
    const button = await screen.findByRole("button", { name: "Use this draft" });
    button.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("provides full size draft controls from opening through review", async () => {
    await open();
    choose(async () => JSON.stringify(file));
    const button = await screen.findByRole("button", { name: "Use this draft" });
    for (const control of [
      screen.getByText("Move a draft to your wallet browser"),
      screen.getByRole("link", { name: /market link/i }),
      screen.getByRole("button", { name: "Save draft file" }),
      screen.getByLabelText("Open draft file"), button,
    ]) expect(control).toHaveClass("min-h-[44px]");
  });

  it("describes save privacy and amount errors only on the save action", async () => {
    await open("wrong");
    const save = screen.getByRole("button", { name: "Save draft file" });
    expect(save).toHaveAccessibleDescription(/keep it private/i);
    await userEvent.click(save);
    expect(save).toHaveAccessibleDescription(/private.*valid amount/i);
    expect(screen.getByLabelText("Open draft file")).not.toHaveAccessibleDescription(/valid amount/i);
  });

  it("links a rejected file to the picker and clears its warning after a valid selection", async () => {
    await open();
    const input = screen.getByLabelText("Open draft file");
    choose(async () => JSON.stringify({ ...file, marketId: "wrong" }));
    const warning = await screen.findByRole("alert");
    expect(input).toHaveAccessibleDescription(warning.textContent!);
    expect(screen.getByRole("button", { name: "Save draft file" })).not.toHaveAccessibleDescription(/market link/i);
    choose(async () => JSON.stringify(file));
    await screen.findByRole("button", { name: "Use this draft" });
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("shows the exact amount and unit for review, then applies only on an explicit click", async () => {
    const apply = await open();
    choose(async () => JSON.stringify(file));
    expect(await screen.findByText(/Sell.*123\.000000000007 BASE/)).toBeVisible();
    expect(apply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Use this draft" }));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith({ side: "sell", typed: file.amount });
    expect(screen.queryByRole("button", { name: "Use this draft" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(/review/i);
    expect(screen.getByRole("status")).not.toHaveFocus();
  });
  it.each(["oversized", "unreadable", "malformed"])("offers a recovery step for %s files without applying them", async kind => {
    const apply = await open();
    const read = vi.fn(async () => {
      if (kind === "unreadable") throw new Error("private file detail");
      return "private file detail";
    });
    choose(read, kind === "oversized" ? 4097 : 250);
    const alert = await screen.findByRole("alert");
    if (kind === "oversized") {
      expect(read).not.toHaveBeenCalled();
      expect(alert).toHaveTextContent(/too large|too big/i);
    } else {
      expect(alert).not.toHaveTextContent(/too large|too big/i);
    }
    expect(alert).toHaveTextContent(kind === "unreadable" ? /try.*again/i : /choose.*draft.*saved|choose.*saved.*draft/i);
    expect(alert).not.toHaveTextContent("private file detail");
    expect(screen.getByLabelText("Open draft file")).toHaveAccessibleDescription(alert.textContent!);
    expect(screen.queryByRole("button", { name: "Use this draft" })).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });

  it("rejects oversized and unreadable files without applying them and accepts a later valid file", async () => {
    const apply = await open();
    const read = vi.fn(async () => JSON.stringify(file));
    choose(read, 4097);
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(read).not.toHaveBeenCalled();
    choose(async () => { throw new Error("private I/O failure"); });
    expect(await screen.findByRole("alert")).not.toHaveTextContent("private I/O failure");
    expect(apply).not.toHaveBeenCalled();
    choose(read);
    expect(await screen.findByRole("button", { name: "Use this draft" })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("a second file supersedes an earlier read, even when the earlier one finishes last", async () => {
    const apply = await open();
    let release!: (value: string) => void;
    choose(() => new Promise(resolve => { release = resolve; }));
    choose(async () => JSON.stringify({ ...file, marketId: "another-market" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/market/i);
    await act(async () => release(JSON.stringify(file)));
    expect(screen.queryByRole("button", { name: "Use this draft" })).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });
  it("explains an unsavable amount without starting a download", async () => {
    await open("wrong");
    await userEvent.click(screen.getByRole("button", { name: "Save draft file" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/amount/i);
    expect(FileSaver.saveAs).not.toHaveBeenCalled();
  });
});
