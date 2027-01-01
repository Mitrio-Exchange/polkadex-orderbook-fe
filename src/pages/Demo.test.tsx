import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Demo } from "./Demo";

const key = "orderbook.demo.v1";
const open = () => render(<MemoryRouter><Demo /></MemoryRouter>);
const click = (name: string) => userEvent.click(screen.getByRole("button", { name, exact: true }));
async function review(action: string, amount: string) {
  await click(action);
  const input = screen.getByRole("textbox", { name: /Amount in/ });
  await userEvent.clear(input);
  await userEvent.type(input, amount);
  await click("Review");
}
beforeEach(() => sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("keeps the practice label distinct from an action before and during review", async () => {
  open();
  const checkMode = () => {
    const label = within(screen.getByRole("banner")).getByText("Demo mode");
    expect(label).toBeVisible();
    expect.soft(screen.getByRole("link", { name: "Leave demo" })).toHaveClass("text-text", "underline", "trade-focus");
    expect.soft(label).toHaveClass("bg-info/15", "text-text");
    expect.soft(label).not.toHaveClass("bg-accent/15");
  };
  checkMode();
  await review("Add funds", "20");
  checkMode();
  expect(screen.getByRole("button", { name: "Use demo wallet" })).toBeEnabled();
  expect(sessionStorage.getItem(key)).toBeNull();
});

it("reviews the source and destination and keeps an abandoned review from moving coins", async () => {
  open();
  await review("Add funds", "20");
  expect(screen.getByText("Move 20 USDT from your demo wallet to the exchange.")).toBeVisible();
  await click("Back");
  expect(sessionStorage.getItem(key)).toBeNull();
  await click("Review");
  await click("Use demo wallet");
  expect(screen.getByRole("status")).toHaveTextContent("20 USDT");
  expect(within(screen.getByRole("row", { name: /^USDT/ })).getAllByRole("cell").map(cell => cell.textContent))
    .toEqual(["20", "0", "80", "100"]);
});
it("shows an honest refusal and lets the trader correct it", async () => {
  open();
  await review("Buy", "1");
  expect(screen.getByRole("alert")).toHaveTextContent(/add funds/i);
  expect(screen.queryByRole("button", { name: "Place practice trade" })).not.toBeInTheDocument();
  expect(sessionStorage.getItem(key)).toBeNull();
});
it("takes focus to every rejected preview and lets a correction reach review without spending", async () => {
  open();
  await review("Add funds", "20");
  await click("Use demo wallet");
  const saved = sessionStorage.getItem(key);
  await review("Buy", "21");
  const check = () => {
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/add funds/i);
    expect.soft(alert).toHaveFocus();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Place practice trade" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy", pressed: true })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Amount in USDT Type the most you want to spend." })).toHaveValue("21");
    expect(sessionStorage.getItem(key)).toBe(saved);
  };
  check();
  await click("Review");
  check();
  const amount = screen.getByRole("textbox", { name: "Amount in USDT Type the most you want to spend." });
  await userEvent.clear(amount);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await userEvent.type(amount, "12.34{Enter}");
  expect(screen.getByRole("heading", { name: "Check the amounts" })).toHaveFocus();
  expect(screen.getByText("Spend up to 12.34 USDT to get up to 6.17 PDEX.")).toBeVisible();
  await click("Back");
  expect(amount).toHaveValue("12.34");
  expect(amount).toHaveFocus();
  expect(sessionStorage.getItem(key)).toBe(saved);
});

it("opens saved history after a lost reply and never enables a second submission", async () => {
  sessionStorage.setItem(key, JSON.stringify([
    { action: "add", coin: "USDT", amount: "20", outcome: "fill" },
    { action: "buy", coin: "USDT", amount: "12", outcome: "lost" },
  ]));
  open();
  expect(screen.getByRole("status")).toHaveTextContent(/reply/);
  expect(screen.queryByRole("button", { name: "Review" })).not.toBeInTheDocument();
  await click("Check demo history");
  expect(screen.getByRole("status")).toHaveTextContent(/6 PDEX/);
  expect(screen.getByRole("button", { name: "Review" })).toBeEnabled();
});
it("offers to start over when saved practice history cannot be read", async () => {
  sessionStorage.setItem(key, "broken");
  sessionStorage.setItem("unrelated.fixture", "keep");
  open();
  expect(screen.getByRole("alert")).toHaveTextContent(/saved demo/);
  expect(screen.queryByRole("button", { name: "Review" })).not.toBeInTheDocument();
  await click("Start a new demo");
  expect(screen.getByRole("button", { name: "Review" })).toBeVisible();
  expect(sessionStorage.getItem("unrelated.fixture")).toBe("keep");
});
it("keeps a practice result usable and warns if the browser cannot save it", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("no space"); });
  open();
  await review("Add funds", "10");
  await click("Use demo wallet");
  expect(screen.getByText("This browser could not save the demo. Keep this page open.")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("10 USDT");
});

it("shows partial fills, releases cancelled funds, and uses wallet prompts only for transfers", async () => {
  open();
  await review("Add funds", "40");
  await click("Use demo wallet");
  await click("Buy");
  await userEvent.click(screen.getByText("Practice settings"));
  await userEvent.selectOptions(screen.getByLabelText("Practice result"), "part");
  await review("Buy", "20");
  await click("Place practice trade");
  expect(screen.getByRole("status")).toHaveTextContent(/5 PDEX/);
  expect(screen.getByRole("status")).toHaveTextContent(/rest/i);
  await click("Sell");
  await userEvent.selectOptions(screen.getByLabelText("Practice result"), "wait");
  await review("Sell", "3");
  await click("Place practice trade");
  expect(within(screen.getByRole("row", { name: /^PDEX/ })).getAllByRole("cell").map(cell => cell.textContent))
    .toEqual(["2", "3", "20", "25"]);
  await click("Cancel waiting trade");
  expect(screen.queryByRole("button", { name: "Use demo wallet" })).not.toBeInTheDocument();
  await review("Send to wallet", "1");
  await click("Use demo wallet");
  expect(within(screen.getByRole("row", { name: /^PDEX/ })).getAllByRole("cell").map(cell => cell.textContent))
    .toEqual(["4", "0", "21", "25"]);
});

it.each([
  ["Add funds", "Your demo wallet said no. Check the amount and try again.", "Use demo wallet"],
  ["Buy", "The practice trade was turned down. Check the amount and try again.", "Place practice trade"],
])("can retry a simulated %s refusal without showing an old success", async (action, message, confirm) => {
  const confirmPractice = () => userEvent.click(screen.getByRole("button", {
    name: confirm === "Use demo wallet" ? /demo wallet$/ : confirm,
  }));
  open();
  await review("Add funds", "30");
  await userEvent.click(screen.getByRole("button", { name: /demo wallet$/ }));
  await click(action);
  await userEvent.click(screen.getByText("Practice settings"));
  await userEvent.selectOptions(screen.getByLabelText("Practice result"), "refuse");
  await review(action, "2");
  const saved = sessionStorage.getItem(key);
  await confirmPractice();
  expect(screen.getByRole("alert")).toHaveTextContent(message);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(sessionStorage.getItem(key)).toBe(saved);
  await click("Review");
  await confirmPractice();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(JSON.parse(sessionStorage.getItem(key)!)).toHaveLength(2);
});

it("requires a fresh amount when a transfer changes coin", async () => {
  open();
  await userEvent.type(screen.getByRole("textbox", { name: "Amount in USDT" }), "8");
  await userEvent.selectOptions(screen.getByLabelText("Coin"), "PDEX");
  const input = screen.getByRole("textbox", { name: "Amount in PDEX" });
  expect(input).toHaveValue("");
  await userEvent.type(input, "2");
  await click("Review");
  expect(screen.getByText("Move 2 PDEX from your demo wallet to the exchange.")).toBeVisible();
  await click("Use demo wallet");
  expect(within(screen.getByRole("row", { name: /^PDEX/ })).getAllByRole("cell").map(cell => cell.textContent))
    .toEqual(["2", "0", "18", "20"]);
});

it("moves keyboard focus through review, editing and the confirmed result", async () => {
  open();
  await review("Add funds", "20");
  expect(screen.getByRole("heading", { name: "Check the amounts" })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "Use demo wallet" })).toHaveFocus();
  await click("Back");
  expect(screen.getByRole("textbox", { name: /Amount in/ })).toHaveFocus();
  await click("Review");
  await click("Use demo wallet");
  expect(screen.getByRole("status")).toHaveFocus();
});

it("takes keyboard focus to a refused demo confirmation", async () => {
  open();
  await userEvent.click(screen.getByText("Practice settings"));
  await userEvent.selectOptions(screen.getByLabelText("Practice result"), "refuse");
  await review("Add funds", "20");
  await click("Use demo wallet");
  expect(screen.getByRole("alert")).toHaveFocus();
});

it("keeps Review primary and identifies the selected practice task without colour", async () => {
  open();
  for (const name of ["Add funds", "Buy", "Sell", "Send to wallet"]) {
    const task = screen.getByRole("button", { name, exact: true });
    await userEvent.click(task);
    expect(task).toHaveAttribute("aria-pressed", "true");
    expect.soft(task).toHaveClass("bg-surface-2", "text-text", "underline", "trade-focus");
    expect.soft(task).not.toHaveClass("bg-accent");
    expect(screen.getByRole("button", { name: "Review" })).toHaveClass("bg-accent");
    for (const other of screen.getAllByRole("button", { pressed: false })) {
      expect(other).not.toHaveClass("underline");
    }
  }
  expect(sessionStorage.getItem(key)).toBeNull();
});

it("pairs the same four headings with every practice coin without changing accessible amounts", () => {
  open();
  const funds = within(screen.getByRole("table", { name: "Your practice funds" }));
  const headings = ["Ready to trade", "In waiting trades", "In your wallet", "Total"];
  const columns = funds.getAllByRole("columnheader");
  expect(columns.map(el => el.textContent)).toEqual(["Coin", ...headings]);
  for (const column of columns) expect(column).toHaveAttribute("scope", "col");
  for (const [coin, wallet] of [["PDEX", "20"], ["USDT", "100"]]) {
    const row = within(funds.getByRole("row", { name: new RegExp("^" + coin) }));
    expect(row.getByRole("rowheader", { name: coin })).toHaveAttribute("scope", "row");
    const cells = row.getAllByRole("cell");
    expect(cells.map(el => el.textContent)).toEqual(["0", "0", wallet, wallet]);
    cells.forEach((cell, index) => {
      expect(cell).toHaveAccessibleName(cell.textContent!);
      const label = cell.querySelector("[data-label]");
      expect(label).toHaveAttribute("data-label", headings[index]);
      expect(label).toHaveAttribute("aria-hidden", "true");
    });
  }
  expect(sessionStorage.getItem(key)).toBeNull();
});

it("keeps all practice choices scalable and keyboard reachable when returning from review", async () => {
  open();
  await review("Add funds", "12.34");
  await click("Back");
  const amount = screen.getByRole("textbox", { name: "Amount in USDT" });
  expect(amount).toHaveFocus();
  expect(amount).toHaveValue("12.34");
  const group = within(screen.getByRole("group", { name: "Choose an action" }));
  const choices = group.getAllByRole("button");
  expect(choices.map(task => task.textContent)).toEqual(["Add funds", "Buy", "Sell", "Send to wallet"]);
  expect(group.getByRole("button", { pressed: true })).toHaveTextContent("Add funds");
  await userEvent.tab({ shift: true });
  expect(screen.getByRole("combobox", { name: "Coin" })).toHaveFocus();
  for (const task of choices.reverse()) {
    await userEvent.tab({ shift: true });
    expect(task).toHaveFocus();
    expect.soft(task).not.toHaveClass("text-[13px]");
    expect.soft(task).toHaveClass("min-h-[44px]");
    expect(task).toHaveAttribute("type", "button");
  }
  await userEvent.keyboard("{Enter}");
  expect(amount).toHaveValue("12.34");
  expect(sessionStorage.getItem(key)).toBeNull();
});
