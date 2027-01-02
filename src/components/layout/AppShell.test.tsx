import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { desktopNav } from "@/lib/routes/nav";
import { CHART_COPY } from "@/copy/chart";
import { SHELL } from "@/copy/shell";
import { TERMS } from "@/copy/terms";
import { HOME } from "@/copy/home";
import { AppShell } from "./AppShell";

vi.mock("./Header", () => ({
  Header: ({ onOpenMobileNav }: { onOpenMobileNav: () => void }) =>
    <button type="button" onClick={onOpenMobileNav}>{SHELL.openMenu}</button>,
}));
vi.mock("./SettingsPanel", () => ({ SettingsPanel: () => null }));
vi.mock("@/features/connect/ConnectWallet", () => ({ ConnectWallet: () => null }));
vi.mock("@/components/account/LockedNotice", () => ({ LockedNotice: () => <p>locked notice</p> }));
vi.mock("@/components/common/ConnectionBanner", () => ({ ConnectionBanner: () => null }));

it("gives the mobile bar the four primary desktop links and marks the current page", () => {
  render(<MemoryRouter initialEntries={["/markets"]}><AppShell /></MemoryRouter>);
  const bar = within(screen.getByRole("navigation", { name: "Main pages" }));
  const links = bar.getAllByRole("link");
  expect(links.map(link => [link.textContent, link.getAttribute("href")]))
    .toEqual(desktopNav().slice(0, 4).map(item => [item.label, item.to]));
  expect(bar.getByRole("link", { name: "Markets" })).toHaveAttribute("aria-current", "page");
  expect(bar.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
});

it("raises the phone bar above the wrapped header only while navigating it", () => {
  render(<MemoryRouter><AppShell /></MemoryRouter>);
  const bar = screen.getByRole("navigation", { name: "Main pages" });
  expect(bar).toHaveClass("z-20", "focus-within:z-[31]");
});

it("waits for the pressed navigation link before changing room for Advanced messages", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const chart = document.createElement("div");
    chart.dataset.priceChart = "ready";
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    main.append(chart, side);
    const home = within(screen.getByRole("navigation", { name: "Main pages" })).getAllByRole("link")[0];
    const notice = document.createElement("li");
    notice.dataset.sonnerToast = "";
    notice.dataset.front = "true";
    fireEvent.pointerDown(home);
    host.append(notice);
    window.dispatchEvent(new Event("resize"));
    expect.soft(host).not.toHaveAttribute("data-advanced");
    fireEvent.pointerCancel(window);
    expect(host).toHaveAttribute("data-advanced");
    fireEvent.pointerDown(home);
    notice.remove();
    window.dispatchEvent(new Event("resize"));
    expect.soft(host).toHaveAttribute("data-advanced");
    fireEvent.blur(window);
    expect(host).not.toHaveAttribute("data-advanced");
  } finally {
    host.remove();
  }
});

it("marks the current mobile destination with a pink bar and readable text", () => {
  render(<MemoryRouter initialEntries={["/wallet/deposit"]}><AppShell /></MemoryRouter>);
  const nav = within(screen.getByRole("navigation", { name: "Main pages" }));
  const active = nav.getByRole("link", { name: "Funds" });
  expect(active).toHaveAttribute("aria-current", "page");
  expect(active).toHaveClass("text-text", "border-b-2", "border-accent");
  expect(active).not.toHaveClass("text-accent-2");
  expect(nav.getByRole("link", { name: "Markets" })).not.toHaveClass("border-accent");
});

it.each([
  ["/", ""], ["/wallet", "?topic=funds"], ["/wallet/deposit", "?topic=add"],
  ["/wallet/send", "?topic=send"], ["/wallet/withdraw", "?topic=send"], ["/wallet/transfer", "?topic=add"],
  ["/wallet/transfer?direction=to-funding&private=fixture", "?topic=send"],
  ["/wallet/bridge", "?topic=bridge"], ["/wallet/accounts", "?topic=permissions"],
  ["/wallet/activity", "?topic=waits"], ["/trading/PDEXUSDT?draft=private", "?topic=limits"],
  ["/swap", "?topic=limits"],
])("opens contextual help separately from %s and leaves the draft in place", (path, query) => {
  render(<MemoryRouter initialEntries={[path]}><AppShell /></MemoryRouter>);
  const link = screen.getByRole("link", { name: "Help with this page" });
  expect(link).toHaveAttribute("href", "/help" + query);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link.getAttribute("rel")).toContain("noreferrer");
});

it("keeps contextual help underlined in the text colour while trading", () => {
  render(<MemoryRouter initialEntries={["/trading/PDEXUSDT"]}><AppShell /></MemoryRouter>);
  const help = screen.getByRole("link", { name: "Help with this page" });
  expect(help).toHaveClass("text-text", "underline");
  expect(help).not.toHaveClass("text-accent-2");
});

it("offers all three legal references to a signed-out visitor in the existing footer", () => {
  render(<MemoryRouter><AppShell /></MemoryRouter>);
  const footer = within(screen.getByRole("contentinfo"));
  for (const [label, path] of [["Terms of use", "/terms"], ["Privacy", "/privacy"], ["Trading risks", "/risks"]]) {
    const link = footer.getByRole("link", { name: label });
    expect(link).toHaveAttribute("href", path);
    expect(link).toHaveAttribute("target", "_blank");
  }
});

it("has one place on every page that asks for a locked key", () => {
  render(<MemoryRouter><AppShell /></MemoryRouter>);
  expect(screen.getAllByText("locked notice")).toHaveLength(1);
});

it("keeps the notice clear of the visible outage and releases its space on recovery and unmount", () => {
  // The warning and phone bar have independent observers. Drive the
  // warning's own callback regardless of child effect order.
  const observed = new Map<Element, { run: () => void; disconnect: ReturnType<typeof vi.fn> }>();
  vi.stubGlobal("ResizeObserver", class {
    constructor(readonly run: () => void) {}
    observe(target: Element) { observed.set(target, this); }
    disconnect = vi.fn();
  });
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  document.body.append(host);
  try {
    const { unmount } = render(<MemoryRouter><AppShell /></MemoryRouter>);
    const band = screen.getByRole("main").parentElement!.firstElementChild!;
    expect(band).toBeDefined();
    expect(observed.has(band)).toBe(true);
    const { run: resize, disconnect } = observed.get(band)!;
    const bounds = vi.spyOn(band, "getBoundingClientRect");
    window.dispatchEvent(new Event("scroll"));
    expect.soft(bounds).not.toHaveBeenCalled();
    const notice = document.createElement("li");
    notice.dataset.sonnerToast = "";
    notice.dataset.front = "true";
    host.append(notice);
    bounds.mockReturnValue(new DOMRect(0, 0, 320, 113));
    resize();
    const top = () => host.style.getPropertyValue("--notice-top");
    expect(parseFloat(top())).toBeGreaterThan(113);
    bounds.mockReturnValue(new DOMRect(0, -80, 320, 113));
    window.dispatchEvent(new Event("scroll"));
    expect(parseFloat(top())).toBeGreaterThan(33);
    expect(parseFloat(top())).toBeLessThan(113);
    bounds.mockReturnValue(new DOMRect(0, 0, 320, 0));
    resize();
    expect(top()).toBe("");
    expect(host.firstChild).toBe(notice);
    host.removeChild(notice);
    bounds.mockClear();
    window.dispatchEvent(new Event("scroll"));
    expect.soft(bounds).not.toHaveBeenCalled();
    host.append(notice);
    bounds.mockReturnValue(new DOMRect(0, 0, 320, 229));
    resize();
    expect(parseFloat(top())).toBeGreaterThan(229);
    unmount();
    expect(disconnect).toHaveBeenCalled();
    window.dispatchEvent(new Event("scroll"));
    expect(top()).toBe("");
  } finally {
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("leaves the market guidance readable as a tall row scrolls past the notices", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    const { unmount } = render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const market = document.createElement("div");
    market.className = "trade-actions";
    const guidance = document.createElement("span");
    guidance.setAttribute("role", "status");
    const choices = document.createElement("div");
    const finder = document.createElement("fieldset");
    const emptySearch = document.createElement("p");
    emptySearch.setAttribute("role", "status");
    finder.append(emptySearch);
    choices.append(finder, guidance);
    market.append(choices);
    const sell = document.createElement("fieldset");
    sell.dataset.side = "Ask";
    main.append(market, sell);
    vi.spyOn(main.parentElement!.firstElementChild!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, -81, 320, 81));
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(new DOMRect(16, 16, 288, 135));
    vi.spyOn(market, "getBoundingClientRect").mockReturnValue(new DOMRect(0, -200, 320, window.innerHeight + 200));
    vi.spyOn(guidance, "getBoundingClientRect").mockReturnValue(new DOMRect(16, 0, 288, 192));
    window.dispatchEvent(new Event("scroll"));
    const top = parseFloat(host.style.getPropertyValue("--notice-top"));
    expect(top).toBeGreaterThanOrEqual(192);
    expect(top + 135).toBeLessThanOrEqual(window.innerHeight);
    unmount();
  } finally {
    host.remove();
  }
});

it("puts a disconnected notice clear of the visible order headings and draft reminder", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    const { unmount } = render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const band = main.parentElement!.firstElementChild!;
    const market = document.createElement("div");
    const reminder = document.createElement("div");
    market.className = reminder.className = "trade-actions";
    const sell = document.createElement("fieldset");
    sell.dataset.side = "Ask";
    const heading = document.createElement("h2");
    heading.textContent = "Sell order";
    sell.append(heading);
    main.append(market, reminder, sell);

    vi.spyOn(band, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1280, 49));
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(new DOMRect(892, 199, 356, 78));
    vi.spyOn(market, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 105, 1280, 78));
    vi.spyOn(reminder, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 183, 1280, 32));
    vi.spyOn(heading, "getBoundingClientRect").mockReturnValue(new DOMRect(998, 236, 260, 20));
    window.dispatchEvent(new Event("scroll"));
    const top = parseFloat(host.style.getPropertyValue("--notice-top"));

    const close = document.createElement("button");
    close.dataset.closeButton = "";
    notice.append(close);
    fireEvent.pointerDown(close);
    vi.spyOn(market, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 105, 1280, 248));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(parseFloat(host.style.getPropertyValue("--notice-top"))).toBe(top);
    fireEvent.pointerCancel(close);
    expect.soft(parseFloat(host.style.getPropertyValue("--notice-top"))).toBeGreaterThan(353);
    window.dispatchEvent(new Event("scroll"));
    expect(parseFloat(host.style.getPropertyValue("--notice-top"))).toBeGreaterThan(353);
    expect(top).toBeGreaterThanOrEqual(256);
    expect(top + 78).toBeLessThanOrEqual(window.innerHeight);
    unmount();
  } finally {
    host.remove();
  }
});

it.each(["release", "cancel", "blur"])("holds Close across reconnection until %s", async action => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  const close = document.createElement("button");
  close.dataset.closeButton = "";
  notice.append(close);
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    main.append(side);
    const bounds = vi.spyOn(main.parentElement!.firstElementChild!, "getBoundingClientRect");
    bounds.mockReturnValue(new DOMRect(0, 0, 1280, 49));
    window.dispatchEvent(new Event("scroll"));
    const top = () => host.style.getPropertyValue("--notice-top");
    const initial = top();
    expect(initial).not.toBe("");
    const pointer = (type: string, id: number) =>
      fireEvent(close, Object.assign(new Event(type, { bubbles: true }), { pointerId: id }));
    pointer("pointerdown", 3);
    bounds.mockReturnValue(new DOMRect(0, 0, 1280, 0));
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBe(initial);
    expect.soft(host.hasAttribute("data-advanced")).toBe(true);
    pointer("pointerup", 4);
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBe(initial);
    if (action === "blur") window.dispatchEvent(new Event("blur"));
    else pointer(action === "release" ? "pointerup" : "pointercancel", 3);
    await waitFor(() => expect(top()).toBe(""));
    expect(host.hasAttribute("data-advanced")).toBe(false);
  } finally {
    host.remove();
  }
});

it("keeps both grouped book actions clear across focus, retry and reconnection", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    const heading = document.createElement("div");
    heading.dataset.bookHeading = "";
    const grouping = document.createElement("select");
    heading.append(grouping);
    const guidance = document.createElement("div");
    guidance.dataset.bookRecovery = "";
    const error = document.createElement("p");
    const hint = document.createElement("p");
    const retry = document.createElement("button");
    guidance.append(error, hint, retry);
    main.append(heading, guidance, side);
    const rect = (el: Element, top: number, height: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(16, top, 288, height));
    const warning = rect(main.parentElement!.firstElementChild!, -1900, 164);
    rect(notice, 16, 78);
    rect(heading, -14, 117);
    rect(grouping, 42, 44);
    rect(guidance, 144, 308);
    rect(error, 168, 80);
    rect(hint, 256, 120);
    rect(retry, 384, 44);
    const bar = rect(screen.getByRole("navigation", { name: HOME.mainPages }), 527, innerHeight - 527);
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    const band = main.parentElement!.firstElementChild! as HTMLElement;
    heading.remove();
    guidance.remove();
    window.dispatchEvent(new Event("scroll"));
    const cap = band.style.maxHeight;
    expect(cap).not.toBe("");
    main.append(heading, guidance);
    window.dispatchEvent(new Event("scroll"));
    expect.soft(band.style.maxHeight, "scrolling the book into view cannot resize the warning").toBe(cap);
    grouping.focus();
    const initial = top();
    expect.soft(initial).toBeGreaterThanOrEqual(432);
    expect.soft(initial + 78).toBeLessThanOrEqual(527);
    retry.focus();
    expect.soft(top()).toBe(initial);
    warning.mockReturnValue(new DOMRect());
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBe(initial);

    // When there is no clear strip, the focused action wins.
    bar.mockReturnValue(new DOMRect(0, 430, 320, innerHeight - 430));
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBeGreaterThanOrEqual(90);
    expect.soft(top() + 78).toBeLessThanOrEqual(380);

    // In this shorter strip there is space for either control but not both.
    // Tab order must take precedence over the static list of obstacles.
    rect(retry, 125, 44);
    bar.mockReturnValue(new DOMRect(0, 192, 320, innerHeight - 192));
    window.dispatchEvent(new Event("resize"));
    expect.soft(top() + 78).toBeLessThanOrEqual(121);
    grouping.focus();
    expect.soft(top()).toBeGreaterThanOrEqual(90);
    expect.soft(top() + 78).toBeLessThanOrEqual(192);
    heading.remove();
    guidance.remove();
    window.dispatchEvent(new Event("scroll"));
    expect(host.style.getPropertyValue("--notice-top")).toBe("");
  } finally {
    host.remove();
  }
});

it("keeps the price, label and duration clear while editing a draft, including after reconnect", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    const heading = document.createElement("h2");
    const caption = document.createElement("label");
    const price = document.createElement("input");
    caption.htmlFor = price.id = "price";
    price.className = "advanced-entry";
    const duration = document.createElement("label");
    const select = document.createElement("select");
    duration.append(select);
    const expires = document.createElement("select");
    side.append(heading, caption, price, duration, expires);
    main.append(side);
    const rect = (el: Element, top: number, height: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(16, top, 288, height));
    const warning = rect(main.parentElement!.firstElementChild!, -900, 82);
    rect(notice, 16, 78);
    rect(heading, 24, 44);
    rect(caption, 86, 16);
    rect(price, 106, 46);
    rect(duration, 164, 46);
    rect(select, 164, 46);
    rect(expires, 423, 44);
    const bar = rect(screen.getByRole("navigation", { name: HOME.mainPages }), 532, innerHeight - 532);
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    expires.focus();
    expect.soft(top()).toBeGreaterThanOrEqual(214);
    price.focus();
    expect.soft(top()).toBeGreaterThanOrEqual(214);
    const initial = top();
    warning.mockReturnValue(new DOMRect());
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBe(initial);
    expect.soft(host.hasAttribute("data-advanced")).toBe(true);

    // A second message expands on hover. Both messages must fit below
    // the expiry when focus is back on the price.
    const second = document.createElement("li");
    second.dataset.sonnerToast = "";
    second.dataset.visible = "true";
    second.dataset.removed = "false";
    second.style.setProperty("--offset", "92px");
    second.style.setProperty("--initial-height", "78px");
    host.append(second);
    rect(expires, 300, 44);
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBeGreaterThanOrEqual(348);
    expect.soft(top() + 170).toBeLessThanOrEqual(532);
    // A single notice would fit above Expires, but two need the
    // remaining space below it, even while the price has focus.
    rect(expires, 314, 44);
    bar.mockReturnValue(new DOMRect(0, 552, 320, innerHeight - 552));
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBeGreaterThanOrEqual(362);
    expect.soft(top() + 170).toBeLessThanOrEqual(552);
    second.remove();

    // Once the heading leaves, the preferred top would cover just
    // the caption, then just the input as the trader scrolls.
    expires.focus();
    rect(heading, -86, 44);
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBeGreaterThanOrEqual(214);
    rect(caption, -20, 16);
    rect(price, 0, 90);
    rect(duration, 104, 46);
    rect(select, 104, 46);
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBeGreaterThanOrEqual(154);
    price.focus();

    // Only the focused control can fit here. Keep its outline visible.
    rect(heading, -86, 44);
    rect(caption, -20, 16);
    rect(price, 10, 46);
    rect(duration, 110, 46);
    rect(select, 110, 46);
    bar.mockReturnValue(new DOMRect(0, 175, 320, innerHeight - 175));
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBeGreaterThanOrEqual(60);
    select.focus();
    expect.soft(top() + 78).toBeLessThanOrEqual(106);
    side.remove();
    window.dispatchEvent(new Event("scroll"));
    expect(host.style.getPropertyValue("--notice-top")).toBe("");
  } finally {
    host.remove();
  }
});

it("keeps the phone drawer scrollable and closes it after choosing Funds", () => {
  render(<MemoryRouter initialEntries={["/markets"]}><AppShell /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: SHELL.openMenu }));
  const close = screen.getByRole("button", { name: SHELL.closeMenu });
  expect.soft(close).toHaveClass("min-h-[44px]", "min-w-[44px]");
  const drawer = close.parentElement!.parentElement!;
  expect.soft(drawer).toHaveClass("max-w-full", "overflow-y-auto");
  const funds = within(drawer).getByRole("link", { name: TERMS.funds });
  fireEvent.click(funds);
  expect(close).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: TERMS.funds })).toHaveAttribute("aria-current", "page");
});

it("takes keyboard focus into the phone drawer, contains Tab and returns to the opener on Escape", async () => {
  render(<MemoryRouter><AppShell /></MemoryRouter>);
  const trigger = screen.getByRole("button", { name: SHELL.openMenu });
  trigger.focus();
  await userEvent.keyboard("{Enter}");
  const close = screen.getByRole("button", { name: SHELL.closeMenu });
  expect.soft(close).toHaveFocus();
  const menu = screen.getByRole("dialog", { name: HOME.mainPages });
  await userEvent.tab({ shift: true });
  expect(menu).toContainElement(document.activeElement as HTMLElement);
  await userEvent.tab();
  expect(close).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(menu).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("keeps the Recent trades read and retry clear after scrolling past the grouping selector", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    const section = document.createElement("section");
    section.dataset.recentTrades = "";
    const title = document.createElement("h2");
    const status = document.createElement("p");
    const button = document.createElement("button");
    section.append(title, status, button);
    main.append(section, side);
    const rect = (el: Element, y: number, height: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(16, y, 288, height));
    rect(notice, 16, 62);
    rect(section, 0, 240);
    rect(title, 0, 64);
    rect(status, 64, 96);
    rect(button, 168, 44);
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBeGreaterThanOrEqual(220);
    // On retry the button disappears and the title receives focus.
    button.remove();
    title.tabIndex = -1;
    title.focus();
    expect.soft(top()).toBeGreaterThanOrEqual(168);
    section.remove();
    window.dispatchEvent(new Event("scroll"));
    expect(host.style.getPropertyValue("--notice-top")).toBe("");
  } finally {
    host.remove();
  }
});

it("holds a pressed order field steady while the notice space changes below grouped prices", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    const input = document.createElement("input");
    input.className = "advanced-entry";
    side.append(input);
    const guidance = document.createElement("div");
    guidance.dataset.bookRecovery = "";
    main.append(guidance, side);
    vi.spyOn(guidance, "getBoundingClientRect").mockReturnValue(new DOMRect(16, 100, 288, 108));
    const size = vi.spyOn(notice, "getBoundingClientRect");
    size.mockReturnValue(new DOMRect(16, 193, 288, 62));
    const space = () => parseFloat(main.style.getPropertyValue("--book-notice-space"));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(space()).toBeGreaterThanOrEqual(62);
    const initial = space();
    const pointer = (event: string, id: number) =>
      fireEvent(input, Object.assign(new Event(event, { bubbles: true }), { pointerId: id }));
    pointer("pointerdown", 1);
    size.mockReturnValue(new DOMRect(16, 193, 288, 130));
    window.dispatchEvent(new Event("resize"));
    pointer("pointerup", 2);
    window.dispatchEvent(new Event("scroll"));
    expect(space()).toBe(initial);
    pointer("pointercancel", 1);
    expect.soft(space()).toBeGreaterThanOrEqual(130);
    pointer("pointerdown", 3);
    notice.remove();
    window.dispatchEvent(new Event("resize"));
    expect.soft(space()).toBeGreaterThanOrEqual(130);
    pointer("pointercancel", 3);
    expect(main.style.getPropertyValue("--book-notice-space")).toBe("");
  } finally {
    host.remove();
  }
});

it("keeps a 48px touch minimum without doubling empty space around enlarged navigation labels", () => {
  render(<MemoryRouter initialEntries={["/trading/UnitVQ"]}><AppShell /></MemoryRouter>);
  const bar = screen.getByRole("navigation", { name: HOME.mainPages });
  expect(bar).toHaveClass("overflow-y-auto", "pb-[env(safe-area-inset-bottom)]");
  const links = within(bar).getAllByRole("link");
  expect(links).toHaveLength(4);
  for (const link of links) {
    expect.soft(link).toHaveClass("min-h-[48px]", "py-[4px]", "text-sm");
    expect(link).not.toHaveClass("h-[48px]");
  }
});

it("keeps sizing clear while scrolling after reconnect and reserves room for the stack above totals", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const form = document.createElement("fieldset");
    form.dataset.side = "Ask";
    const sizing = document.createElement("div");
    sizing.dataset.orderSizing = "";
    const slider = document.createElement("input");
    slider.type = "range";
    sizing.append(slider);
    form.append(sizing);
    main.append(form);
    const rect = (el: Element, top: number, height: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(16, top, 288, height));
    rect(notice, 16, 62);
    rect(sizing, 32, 190);
    rect(slider, 178, 44);
    rect(screen.getByRole("navigation", { name: HOME.mainPages }), 440, innerHeight - 440);
    const warning = rect(main.parentElement!.firstElementChild!, -100, 50);
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    const space = () => parseFloat(main.style.getPropertyValue("--sizing-notice-space"));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBeGreaterThanOrEqual(230);
    expect.soft(space()).toBeGreaterThanOrEqual(62);
    warning.mockReturnValue(new DOMRect());
    const second = document.createElement("li");
    second.dataset.sonnerToast = "";
    second.dataset.visible = "true";
    second.dataset.removed = "false";
    second.style.setProperty("--offset", "76px");
    second.style.setProperty("--initial-height", "62px");
    host.append(second);
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBeGreaterThanOrEqual(230);
    expect.soft(top() + 138).toBeLessThanOrEqual(432);
    expect.soft(space()).toBeGreaterThanOrEqual(138);
    const before = space();
    fireEvent.pointerDown(slider);
    second.remove();
    window.dispatchEvent(new Event("resize"));
    expect(space()).toBe(before);
    fireEvent.pointerCancel(slider);
    expect.soft(space()).toBeLessThan(before);
    notice.remove();
    window.dispatchEvent(new Event("scroll"));
    expect(main.style.getPropertyValue("--sizing-notice-space")).toBe("");
    expect(host.hasAttribute("data-warning")).toBe(false);
  } finally {
    host.remove();
  }
});

it("protects option help through recovery and leaves room after long duration guidance", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    const duration = document.createElement("select");
    const help = document.createElement("p");
    help.dataset.orderHelp = "duration";
    const post = document.createElement("label");
    const detail = document.createElement("p");
    detail.dataset.orderHelp = "post";
    side.append(duration, help, post, detail);
    main.append(side);
    const rect = (el: Element, top: number, height: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(16, top, 288, height));
    rect(notice, 16, 62);
    const control = rect(duration, 12, 88);
    const description = rect(help, 116, 128);
    rect(post, 330, 44);
    const extra = rect(detail, 390, 96);
    rect(screen.getByRole("navigation", { name: HOME.mainPages }), 500, innerHeight - 500);
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    const space = () => main.style.getPropertyValue("--duration-notice-space");
    duration.focus();
    expect.soft(top()).toBe(252);
    expect.soft(parseFloat(space())).toBeGreaterThanOrEqual(62);
    const second = document.createElement("li");
    second.dataset.sonnerToast = "";
    second.dataset.visible = "true";
    second.dataset.removed = "false";
    second.style.setProperty("--offset", "76px");
    second.style.setProperty("--initial-height", "62px");
    host.append(second);
    window.dispatchEvent(new Event("resize"));
    expect.soft(parseFloat(space())).toBeGreaterThanOrEqual(138);
    // Releasing a pressed control can shrink the gap, never a mid-press resize.
    const before = space();
    fireEvent.pointerDown(post);
    second.remove();
    window.dispatchEvent(new Event("resize"));
    expect(space()).toBe(before);
    fireEvent.pointerCancel(post);
    expect.soft(parseFloat(space())).toBeLessThan(parseFloat(before));
    // At ordinary text a short hint can share the existing layout.
    description.mockReturnValue(new DOMRect(16, 116, 288, 32));
    window.dispatchEvent(new Event("resize"));
    expect.soft(space()).toBe("");
    expect.soft(top()).toBe(156);
    // Reading just the end of another explanation must work after the
    // connection banner and fields have scrolled away.
    control.mockReturnValue(new DOMRect());
    description.mockReturnValue(new DOMRect());
    post.remove();
    extra.mockReturnValue(new DOMRect(16, -20, 288, 120));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBeGreaterThanOrEqual(108);
    description.mockReturnValue(new DOMRect(16, 116, 288, 128));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(space()).not.toBe("");
    notice.remove();
    window.dispatchEvent(new Event("scroll"));
    expect(space()).toBe("");
  } finally {
    host.remove();
  }
});

it("repositions on chart status changes without a page resize and holds a pressed retry", async () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    const { unmount } = render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const chart = document.createElement("div");
    chart.dataset.priceChart = "loading";
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    chart.append(status);
    main.append(chart, side);
    const rect = (el: Element, top: number, height: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(16, top, 288, height));
    rect(notice, 16, 78);
    const message = rect(status, 42, 40);
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBe(90);
    const panel = document.createElement("div");
    panel.dataset.chartRetry = "";
    const retry = document.createElement("button");
    panel.append(retry);
    rect(panel, 110, 100);
    status.setAttribute("role", "alert");
    message.mockReturnValue(new DOMRect(16, 42, 288, 60));
    chart.append(panel);
    chart.dataset.priceChart = "failed";
    await Promise.resolve();
    expect.soft(top()).toBe(218);
    fireEvent.pointerDown(retry);
    panel.remove();
    chart.dataset.priceChart = "loading";
    message.mockReturnValue(new DOMRect(16, 42, 288, 40));
    await Promise.resolve();
    expect.soft(top()).toBe(218);
    fireEvent.pointerCancel(window);
    expect.soft(top()).toBe(90);
    const coverage = document.createElement("div");
    coverage.dataset.chartCoverage = "";
    rect(coverage, 105, 50);
    chart.append(coverage);
    chart.dataset.priceChart = "ready-busy";
    await Promise.resolve();
    expect.soft(top()).toBe(163);
    status.remove();
    chart.dataset.priceChart = "ready";
    await Promise.resolve();
    expect.soft(top()).toBe(16);
    unmount();
    expect(host.style.getPropertyValue("--notice-top")).toBe("");
  } finally {
    host.remove();
  }
});

it("keeps the complete draft reminder clear before price coverage but yields to failures", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const market = document.createElement("div");
    const reminder = document.createElement("div");
    market.className = reminder.className = "trade-actions";
    const chart = document.createElement("div");
    chart.dataset.priceChart = "ready";
    const interval = document.createElement("button");
    interval.setAttribute("aria-label", CHART_COPY.interval);
    const info = document.createElement("div");
    info.dataset.chartCoverage = "";
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    chart.append(interval, info);
    main.append(market, reminder, chart, side);
    const box = (top: number, height: number) => new DOMRect(16, top, 288, height);
    const nav = screen.getByRole("navigation", { name: "Main pages" });
    vi.spyOn(nav, "getBoundingClientRect").mockReturnValue(box(467, window.innerHeight - 467));
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(box(16, 156));
    const position = vi.spyOn(reminder, "getBoundingClientRect").mockReturnValue(box(32, 160));
    vi.spyOn(interval, "getBoundingClientRect").mockReturnValue(box(225, 44));
    vi.spyOn(info, "getBoundingClientRect").mockReturnValue(box(274, 60));
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    interval.focus();
    expect.soft(top()).toBe(277);
    position.mockReturnValue(box(-32, 224));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBe(16);
    position.mockReturnValue(box(32, 160));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBe(277);
    fireEvent.pointerDown(interval);
    chart.dataset.priceChart = "failed";
    delete info.dataset.chartCoverage;
    info.setAttribute("role", "alert");
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBe(277);
    fireEvent.pointerCancel(window);
    expect(top()).toBe(16);
  } finally {
    host.remove();
  }
});

it("makes space for messages before history and holds it while a history tab is pressed", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const chart = document.createElement("div");
    chart.dataset.priceChart = "ready";
    const coverage = document.createElement("div");
    coverage.dataset.chartCoverage = "";
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    const tab = document.createElement("button");
    chart.append(coverage);
    main.append(chart, tab, side);
    const box = (top: number, height: number) => new DOMRect(16, top, 288, height);
    const size = vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(box(16, 62));
    vi.spyOn(chart, "getBoundingClientRect").mockReturnValue(box(8, 340));
    vi.spyOn(coverage, "getBoundingClientRect").mockReturnValue(box(64, 22));
    const space = () => parseFloat(main.style.getPropertyValue("--chart-notice-space"));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(parseFloat(host.style.getPropertyValue("--notice-top"))).toBe(356);
    expect.soft(space()).toBeGreaterThanOrEqual(70);
    const before = space();
    fireEvent.pointerDown(tab);
    size.mockReturnValue(box(16, 118));
    window.dispatchEvent(new Event("resize"));
    expect(space()).toBe(before);
    fireEvent.pointerCancel(window);
    expect.soft(space()).toBeGreaterThanOrEqual(126);
    chart.remove();
    window.dispatchEvent(new Event("scroll"));
    expect(main.style.getPropertyValue("--chart-notice-space")).toBe("");
  } finally {
    host.remove();
  }
});

it("keeps chart spacing stable when it pushes the book below the viewport after recovery", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const chart = document.createElement("div");
    chart.dataset.priceChart = "unconfigured";
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    chart.append(status);
    const book = document.createElement("div");
    book.dataset.bookHeading = "";
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    main.append(chart, book, side);
    const box = (y: number, h: number) => new DOMRect(16, y, 288, h);
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(box(16, 62));
    vi.spyOn(chart, "getBoundingClientRect").mockReturnValue(box(-440, 340));
    vi.spyOn(status, "getBoundingClientRect").mockReturnValue(box(-330, 60));
    const space = () => parseFloat(main.style.getPropertyValue("--chart-notice-space")) || 0;
    // History fills the screen between chart and book. The extra room
    // below the chart moves the next heading beyond the bottom edge.
    vi.spyOn(book, "getBoundingClientRect").mockImplementation(() => box(innerHeight - 40 + space(), 60));
    const warning = vi.spyOn(main.parentElement!.firstElementChild!, "getBoundingClientRect").mockReturnValue(box(-920, 60));
    window.dispatchEvent(new Event("scroll"));
    expect(space()).toBe(70);
    warning.mockReturnValue(new DOMRect());
    const samples = Array.from({ length: 4 }, () => {
      window.dispatchEvent(new Event("resize"));
      return space();
    });
    expect.soft(samples).toEqual([70, 70, 70, 70]);
    notice.remove();
    window.dispatchEvent(new Event("resize"));
    expect(space()).toBe(0);
  } finally {
    host.remove();
  }
});

it("reserves the live heights of all visible messages after text and width changes", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const list = document.createElement("ol");
  list.style.setProperty("--gap", "14px");
  host.append(list);
  const add = (front: boolean) => {
    const item = document.createElement("li");
    Object.assign(item.dataset, { sonnerToast: "", front: String(front), visible: "true", removed: "false" });
    item.style.setProperty("--initial-height", "62px");
    item.style.setProperty("--offset", front ? "0px" : "76px");
    list.append(item);
    return vi.spyOn(item, "offsetHeight", "get");
  };
  const first = add(true);
  const older = add(false);
  const hidden = add(false);
  list.lastElementChild!.setAttribute("data-visible", "false");
  hidden.mockReturnValue(500);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const chart = document.createElement("div");
    chart.dataset.priceChart = "ready";
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    main.append(chart, side);
    const reserve = () => {
      window.dispatchEvent(new Event("resize"));
      return parseFloat(main.style.getPropertyValue("--chart-notice-space"));
    };
    first.mockReturnValue(102);
    older.mockReturnValue(82);
    expect.soft(reserve()).toBe(102 + 14 + 82 + 8);
    older.mockReturnValue(134);
    expect.soft(reserve()).toBe(102 + 14 + 134 + 8);
    first.mockReturnValue(62);
    older.mockReturnValue(62);
    expect.soft(reserve()).toBe(62 + 14 + 62 + 8);
    list.children[1].setAttribute("data-removed", "true");
    expect.soft(reserve()).toBe(62 + 8);
  } finally {
    host.remove();
  }
});

it("fits the notice below a five-line duration explanation just above phone navigation", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const card = document.createElement("li");
  card.dataset.sonnerToast = "";
  card.dataset.front = "true";
  host.append(card);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    const price = document.createElement("label");
    const control = document.createElement("select");
    const help = document.createElement("p");
    help.dataset.orderHelp = "duration";
    side.append(price, control, help);
    screen.getByRole("main").append(side);
    const rect = (el: Element, y: number, height: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(16, y, 288, height));
    rect(card, 16, 75);
    rect(price, 72, 130);
    rect(control, 226, 138);
    rect(help, 380, 160);
    rect(screen.getByRole("navigation", { name: HOME.mainPages }), 619, innerHeight - 619);
    control.focus();
    const top = parseFloat(host.style.getPropertyValue("--notice-top"));
    expect.soft(top).toBeGreaterThanOrEqual(542);
    expect.soft(top + 75).toBeLessThanOrEqual(617);
  } finally {
    host.remove();
  }
});

it("places a notice below the recovered plot when the disclosure makes the card too tall", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const chart = document.createElement("div");
    chart.dataset.priceChart = "ready";
    const coverage = document.createElement("div");
    coverage.dataset.chartCoverage = "";
    const plot = document.createElement("div");
    plot.setAttribute("role", "img");
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    chart.append(coverage, plot);
    main.append(chart, side);
    const box = (top: number, height: number) => new DOMRect(16, top, 288, height);
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(box(16, 180));
    vi.spyOn(chart, "getBoundingClientRect").mockReturnValue(box(8, innerHeight - 120));
    vi.spyOn(coverage, "getBoundingClientRect").mockReturnValue(box(8, 92));
    vi.spyOn(plot, "getBoundingClientRect").mockReturnValue(box(100, innerHeight - 320));
    window.dispatchEvent(new Event("scroll"));
    const top = parseFloat(host.style.getPropertyValue("--notice-top"));
    expect(top).toBeGreaterThanOrEqual(plot.getBoundingClientRect().bottom + 8);
    expect(top + 180).toBeLessThanOrEqual(innerHeight);
  } finally {
    host.remove();
  }
});

it("keeps Waiting trades feedback clear as the read changes and freezes placement during a press", async () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const chart = document.createElement("div");
    chart.dataset.priceChart = "ready";
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    const list = document.createElement("div");
    list.dataset.waitingState = "loading";
    const status = document.createElement("div");
    status.className = "waiting-status";
    list.append(status);
    main.append(chart, list, side);
    vi.spyOn(list, "getBoundingClientRect").mockReturnValue(new DOMRect(16, 0, 736, 168));
    const face = vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(new DOMRect(380, 16, 356, 78));
    const message = vi.spyOn(status, "getBoundingClientRect").mockReturnValue(new DOMRect(16, 42, 736, 40));
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    const room = () => main.style.getPropertyValue("--waiting-notice-space");
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBe(90);
    expect.soft(room()).toBe("380px");
    message.mockReturnValue(new DOMRect(16, 42, 736, 80));
    list.dataset.waitingState = "failed";
    await Promise.resolve();
    expect.soft(top()).toBe(130);
    fireEvent.pointerDown(side);
    face.mockReturnValue(new DOMRect(400, 16, 336, 78));
    message.mockReturnValue(new DOMRect(16, 42, 376, 40));
    list.dataset.waitingState = "empty";
    await Promise.resolve();
    expect.soft(top()).toBe(130);
    expect.soft(room()).toBe("380px");
    fireEvent.pointerCancel(window);
    expect.soft(top()).toBe(16);
    expect.soft(room()).toBe("360px");
    status.remove();
    list.dataset.waitingState = "ready";
    await Promise.resolve();
    expect(room()).toBe("");
    list.append(status);
    list.dataset.waitingState = "disconnected";
    await Promise.resolve();
    expect.soft(room()).toBe("360px");
    notice.remove();
    await Promise.resolve();
    expect(room()).toBe("");
  } finally {
    host.remove();
  }
});

it("keeps the history strip and selected panel clear without a chart and defers changes under a pressed tab", async () => {
  const observed = new Set<Element>();
  let resize = () => {};
  vi.stubGlobal("ResizeObserver", class {
    constructor(run: () => void) { resize = run; }
    observe(target: Element) { observed.add(target); }
    unobserve(target: Element) { observed.delete(target); }
    disconnect() { observed.clear(); }
  });
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const side = document.createElement("fieldset");
    side.dataset.side = "Bid";
    const tabs = document.createElement("div");
    tabs.className = "advanced-history";
    const choice = document.createElement("button");
    tabs.append(choice);
    const panel = document.createElement("div");
    main.append(tabs, panel, side);
    const box = (top: number, height: number) => new DOMRect(16, top, 288, height);
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(box(16, 62));
    const strip = vi.spyOn(tabs, "getBoundingClientRect").mockReturnValue(box(24, 100));
    const feedback = vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(box(132, 56));
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top()).toBe(132);
    panel.dataset.historyPanel = "balances";
    await Promise.resolve();
    expect.soft(top()).toBe(196);
    // The lazy history read can replace a spinner without resizing main.
    expect.soft(observed.has(panel)).toBe(true);
    feedback.mockReturnValue(box(132, 90));
    if (observed.has(panel)) resize();
    expect.soft(top()).toBe(230);
    fireEvent.pointerDown(choice);
    strip.mockReturnValue(box(24, 240));
    window.dispatchEvent(new Event("resize"));
    expect.soft(top()).toBe(230);
    fireEvent.pointerCancel(window);
    expect.soft(top()).toBe(272);
    strip.mockReturnValue(box(-130, 100));
    delete panel.dataset.historyPanel;
    await Promise.resolve();
    expect.soft(observed.has(panel)).toBe(false);
    expect(host.hasAttribute("data-warning")).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    host.remove();
  }
});

it("reserves the Recent trades edge for notices without a Waiting trades status", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const trades = document.createElement("section");
    trades.dataset.recentTrades = "";
    const check = document.createElement("button");
    trades.append(check);
    const side = document.createElement("fieldset");
    side.dataset.side = "Ask";
    main.append(trades, side);
    vi.spyOn(trades, "getBoundingClientRect").mockReturnValue(new DOMRect(33, 310, 702, 220));
    const face = vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(new DOMRect(380, 16, 356, 135));
    const room = () => main.style.getPropertyValue("--recent-notice-space");
    window.dispatchEvent(new Event("scroll"));
    expect.soft(room()).toBe("363px");
    fireEvent.pointerDown(check);
    face.mockReturnValue(new DOMRect(412, 16, 356, 135));
    window.dispatchEvent(new Event("resize"));
    expect.soft(room()).toBe("363px");
    fireEvent.pointerCancel(window);
    expect.soft(room()).toBe("331px");
    notice.remove();
    window.dispatchEvent(new Event("resize"));
    expect(room()).toBe("");
  } finally {
    host.remove();
  }
});

it("marks Trade in both the bar and drawer off the landing market without changing the link", async () => {
  render(<MemoryRouter initialEntries={["/trading/UnitVQ?view=advanced"]}><AppShell /></MemoryRouter>);
  const nav = screen.getByRole("navigation", { name: HOME.mainPages });
  const trade = within(nav).getByRole("link", { name: TERMS.trade });
  const destination = desktopNav().find(item => item.label === TERMS.trade)!.to;
  expect.soft(trade).toHaveAttribute("aria-current", "page");
  expect.soft(trade).toHaveClass("border-accent", "text-text");
  expect(trade).toHaveAttribute("href", destination);
  await userEvent.click(screen.getByRole("button", { name: SHELL.openMenu }));
  const drawer = screen.getByRole("dialog", { name: HOME.mainPages });
  const active = within(drawer).getByRole("link", { name: TERMS.trade });
  expect(active).toHaveAttribute("href", destination);
  expect(active).toHaveAttribute("aria-current", "page");
  expect(active).toHaveClass("bg-surface-2");
});

it("shows a noninteractive scroll hint only while more destinations are outside the phone bar", async () => {
  render(<MemoryRouter initialEntries={["/wallet/activity"]}><AppShell /></MemoryRouter>);
  const nav = screen.getByRole("navigation", { name: HOME.mainPages });
  const funds = within(nav).getByRole("link", { name: TERMS.funds });
  const cue = () => nav.querySelector("[data-nav-scroll-cue]");
  expect(cue()).toBeNull();
  funds.focus();
  Object.defineProperty(nav, "clientHeight", { value: 101 });
  Object.defineProperty(nav, "scrollHeight", { value: 360, configurable: true });
  fireEvent.resize(window);
  await waitFor(() => expect(cue()).toHaveTextContent("Scroll"));
  expect(cue()).toHaveTextContent(TERMS.funds);
  expect(cue()).toHaveAttribute("aria-hidden", "true");
  expect(cue()?.querySelector("button, a, [tabindex]")).toBeNull();
  expect(funds).toHaveFocus();
  Object.defineProperty(nav, "scrollHeight", { value: 101 });
  fireEvent.resize(window);
  await waitFor(() => expect(cue()).toBeNull());
  expect(funds).toHaveFocus();
});

it("protects the selected view when the notice can clear only one row, with focus first", () => {
  const host = document.createElement("div");
  host.dataset.noticeHost = "";
  const notice = document.createElement("li");
  notice.dataset.sonnerToast = "";
  notice.dataset.front = "true";
  host.append(notice);
  document.body.append(host);
  try {
    const { unmount } = render(<MemoryRouter><AppShell /></MemoryRouter>);
    const main = screen.getByRole("main");
    const market = document.createElement("div");
    market.className = "trade-actions";
    const views = document.createElement("fieldset");
    const simple = document.createElement("button");
    const advanced = document.createElement("button");
    simple.setAttribute("aria-pressed", "false");
    advanced.setAttribute("aria-pressed", "true");
    views.append(simple, advanced);
    market.append(views);
    main.append(market);
    vi.spyOn(main.parentElement!.firstElementChild!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, -81, 320, 81));
    const bar = screen.getByRole("navigation", { name: HOME.mainPages });
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 456, 320, window.innerHeight - 456));
    vi.spyOn(notice, "getBoundingClientRect").mockReturnValue(new DOMRect(16, 16, 288, 156));
    vi.spyOn(simple, "getBoundingClientRect").mockReturnValue(new DOMRect(17, 130, 286, 98));
    vi.spyOn(advanced, "getBoundingClientRect").mockReturnValue(new DOMRect(17, 228, 286, 98));
    const top = () => parseFloat(host.style.getPropertyValue("--notice-top"));
    window.dispatchEvent(new Event("scroll"));
    expect.soft(top() + 156).toBeLessThanOrEqual(228);
    simple.focus();
    expect(top()).toBeGreaterThanOrEqual(228);
    advanced.focus();
    expect(top() + 156).toBeLessThanOrEqual(228);
    unmount();
  } finally {
    host.remove();
  }
});
