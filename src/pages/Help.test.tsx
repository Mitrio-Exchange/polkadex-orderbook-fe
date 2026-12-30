import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { HELP } from "@/copy/help";
import { BRAND } from "@/config/brand";
import { AppRouter } from "@/providers/AppRouter";

const titles = [
  "Set up a wallet", "Choose what this device can do", "Add coins to trade",
  "Coins held for trades", "Set a price limit", "Check a waiting trade",
  "Send coins to your wallet", "Move coins from a second network", "Get your keys or coins back",
];

function openHelp(query = "") {
  window.history.replaceState(null, "", "/help" + query);
  render(<AppRouter mode="production"><p>Live exchange</p></AppRouter>);
}

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

it("serves all nine journey topics without mounting the exchange", () => {
  openHelp();
  expect(screen.queryByText("Live exchange")).not.toBeInTheDocument();
  for (const name of titles) expect(screen.getByRole("heading", { name })).toBeVisible();
});

it("opens the linked help topic and can show every topic again", () => {
  openHelp("?topic=waits");
  expect(screen.getByRole("heading", { name: "Check a waiting trade" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Set up a wallet" })).toBeNull();
  expect(screen.getByRole("link", { name: "Open History" })).toHaveAttribute("href", "/wallet/activity");
  fireEvent.click(screen.getByRole("button", { name: "Show all topics" }));
  expect(screen.getByRole("heading", { name: "Set up a wallet" })).toBeVisible();
});

it("searches across topic titles and answers even from a different topic", () => {
  openHelp("?topic=setup");
  const search = screen.getByRole("searchbox", { name: "Search help" });
  fireEvent.change(search, { target: { value: "   BACKUP   file " } });
  expect(screen.getByRole("heading", { name: "Get your keys or coins back" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Set up a wallet" })).toBeNull();
  fireEvent.change(search, { target: { value: "unmatched phrase" } });
  expect(screen.getByRole("status")).toHaveTextContent("No topics match");
  fireEvent.click(screen.getByRole("button", { name: "Show all topics" }));
  expect(search).toHaveValue("");
  for (const name of titles) expect(screen.getByRole("heading", { name })).toBeVisible();
});

it("copies only the reviewed diagnostic fields after a second explicit action", async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: copy }, onLine: false });
  localStorage.setItem("signedRequest", "private-fixture");
  try {
    openHelp("?topic=constructor&signature=private-fixture");
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "private search fixture" } });
    expect(screen.queryByRole("button", { name: "Copy these details" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Review support details" }));
    const report = screen.getByLabelText("Details to share").textContent!;
    expect(JSON.parse(report)).toEqual({ topic: "general", hosting: "web", browserOnline: false });
    expect(copy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Copy these details" }));
    expect(await screen.findByText("Details copied.")).toBeVisible();
    expect(copy).toHaveBeenCalledTimes(1);
    expect(copy).toHaveBeenCalledWith(report);
  } finally { localStorage.removeItem("signedRequest"); }
});

it("leaves the same reviewed details available when copying is denied", async () => {
  vi.stubGlobal("navigator", { ...navigator, onLine: true, clipboard: { writeText: vi.fn().mockRejectedValue(new Error("private failure")) } });
  openHelp("?topic=funds");
  fireEvent.click(screen.getByRole("button", { name: "Review support details" }));
  fireEvent.click(screen.getByRole("button", { name: "Copy these details" }));
  expect(await screen.findByText("You can still copy this text by hand.")).toBeVisible();
  expect(JSON.parse(screen.getByLabelText("Details to share").textContent!)).toEqual({ topic: "funds", hosting: "web", browserOnline: true });
  expect(screen.queryByText("private failure")).toBeNull();
});

it.each([
  ["permissions", "Choose what this device can do"],
  ["recovery", "Get your keys or coins back"],
  ["withdraw", "Send coins to your wallet"],
  ["deposit", "Add coins to trade"],
  ["held funds", "Coins held for trades"],
])("finds the plain-language answer to %s", (query, title) => {
  openHelp();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
  expect(screen.getByRole("heading", { name: title })).toBeVisible();
});

it("offers separate paths to restore a local key and check direct withdrawal", () => {
  openHelp("?topic=recovery");
  expect(screen.getByRole("link", { name: "Restore a trading key" })).toHaveAttribute("href", "/wallet/accounts");
  expect(screen.getByRole("link", { name: "Check if I can take coins out" })).toHaveAttribute("href", "/exit");
});

it.each([
  ["risks", "real coins", "/risks"],
  ["privacy", "error report", "/privacy"],
  ["terms", "terms", "/terms"],
])("finds the %s launch FAQ and opens its document", (topic, query, path) => {
  openHelp("?topic=" + topic);
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
  expect(screen.getAllByRole("link").some(link => link.getAttribute("href") === path)).toBe(true);
});

it("gives former ocex users the approved public destination without forwarding their draft", () => {
  openHelp("?topic=legacy&draft=private");
  const link = screen.getByRole("link", { name: /go to the new site/i });
  expect(screen.getByText(/old ocex app has closed/i)).toBeVisible();
  expect(link).toHaveAttribute("href", `https://${BRAND.domain}`);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link.getAttribute("rel")).toContain("noreferrer");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ocex" } });
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
});

it("uses underlined theme text for every help link and support action", () => {
  openHelp();
  const actions = [...screen.getAllByRole("link"), screen.getByRole("button", { name: HELP.review })];
  fireEvent.click(screen.getByRole("button", { name: HELP.review }));
  actions.push(screen.getByRole("button", { name: HELP.copy }));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "no match" } });
  actions.push(screen.getByRole("button", { name: HELP.all }));
  for (const action of actions) expect(action).toHaveClass("underline", "text-text");
});

it("returns keyboard focus to search after clearing an empty Help result", async () => {
  openHelp();
  const search = screen.getByRole("searchbox", { name: HELP.search });
  await userEvent.type(search, "zzzxyz");
  expect(screen.getByText(HELP.noMatch)).toBeVisible();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: HELP.all })).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(search).toHaveFocus();
  expect(search).toHaveValue("");
  expect(screen.queryByText(HELP.noMatch)).toBeNull();
  expect(screen.getByRole("link", { name: HELP.restore })).toBeVisible();
});

it("does not open the keyboard when Show all topics is clicked with a pointer", async () => {
  openHelp("?topic=setup");
  await userEvent.click(screen.getByRole("button", { name: HELP.all }));
  expect(screen.getByRole("link", { name: HELP.restore })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: HELP.search })).not.toHaveFocus();
});

it.each([
  ["production", "/help?topic=constructor", "general", "General help", "web", "Website", false],
  ["ipfs", "/nested/#/help?topic=funds", "funds", "Coins held for trades", "ipfs", "IPFS copy", true],
] as const)("explains the reviewed values before copying in %s", async (mode, path, topic, title, hosting, site, online) => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const browser = { ...navigator, clipboard: { writeText }, onLine: online as boolean };
  vi.stubGlobal("navigator", browser);
  window.history.replaceState(null, "", path);
  render(<AppRouter mode={mode}><p>Live exchange</p></AppRouter>);
  expect(screen.queryByRole("term")).toBeNull();
  expect(screen.queryByRole("button", { name: HELP.copy })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: HELP.review }));
  expect(writeText).not.toHaveBeenCalled();
  const report = JSON.stringify({ topic, hosting, browserOnline: online }, null, 2);
  expect(screen.getByLabelText(HELP.preview).textContent).toBe(report);
  const checkValues = () => {
    const terms = screen.getAllByRole("term");
    expect(terms.map(term => term.textContent)).toEqual(["Help topic", "Site type", "Browser connection"]);
    expect(terms.map(term => term.nextElementSibling?.textContent)).toEqual([title, site, online ? "Online" : "Offline"]);
    for (const term of terms) expect(term.nextElementSibling?.tagName).toBe("DD");
  };
  checkValues();
  browser.onLine = !online;
  fireEvent.click(screen.getByRole("button", { name: HELP.copy }));
  expect(await screen.findByText(HELP.copied)).toBeVisible();
  expect(writeText).toHaveBeenCalledExactlyOnceWith(report);
  checkValues();
});

it("offers manual selection of the exact text on refusal and clears the review with its topic", async () => {
  vi.stubGlobal("navigator", { ...navigator, onLine: true, clipboard: undefined });
  openHelp("?topic=waits");
  fireEvent.click(screen.getByRole("button", { name: HELP.review }));
  expect(screen.getByRole("heading", { name: "Support details" })).toHaveFocus();
  const text = screen.getByLabelText(HELP.preview);
  expect(text).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: HELP.copy }));
  expect(await screen.findByText(HELP.copyFailed)).toBeVisible();
  expect(text).toBeVisible();
  expect(text).toHaveAttribute("readonly");
  fireEvent.click(screen.getByText("Exact text to copy"));
  expect(text).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: HELP.copy }));
  expect(text).toBeVisible();
  expect(text).toHaveValue(JSON.stringify({ topic: "waits", hosting: "web", browserOnline: true }, null, 2));
  fireEvent.click(screen.getByRole("button", { name: HELP.all }));
  expect(screen.queryByLabelText(HELP.preview)).toBeNull();
  expect(screen.queryByRole("term")).toBeNull();
  expect(screen.queryByText(HELP.copyFailed)).toBeNull();
});

it("ignores duplicate Copy and a late completion after reviewing a changed browser connection", async () => {
  let finish!: () => void;
  const writeText = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const browser = { ...navigator, onLine: true, clipboard: { writeText } };
  vi.stubGlobal("navigator", browser);
  openHelp("?topic=setup");
  const review = screen.getByRole("button", { name: HELP.review });
  fireEvent.click(review);
  const copy = screen.getByRole("button", { name: HELP.copy });
  fireEvent.click(copy);
  fireEvent.click(copy);
  expect.soft(writeText).toHaveBeenCalledTimes(1);
  expect.soft(copy).toHaveAttribute("aria-disabled", "true");
  expect.soft(screen.queryByText("Copying details...")).toBeInTheDocument();
  browser.onLine = false;
  fireEvent.click(review);
  await act(async () => finish());
  expect(screen.queryByText(HELP.copied)).toBeNull();
  expect(screen.getByText("Offline")).toBeVisible();
  expect(screen.getByLabelText(HELP.preview).textContent).toContain('"browserOnline": false');
  expect(screen.getByRole("button", { name: HELP.copy })).not.toHaveAttribute("aria-disabled", "true");
});
