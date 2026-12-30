import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

/*
 * The store, the persistence and the producers all already existed in the
 * vendored core. E12-S7 is only the wiring - so the wiring is what this tests.
 *
 * That gap has bitten this app three times: the favourite-market star toggled a
 * value nothing had ever called, withdrawn funds were claimable by a provider
 * that was never mounted, and the Pro order form computed two validation
 * messages and rendered neither. A tested decision behind an untested wire is
 * indistinguishable from a feature that does nothing.
 */

const onReadNotification = vi.fn();
const onReadAllNotifications = vi.fn();
const onRemoveNotification = vi.fn();
const onClearNotifications = vi.fn();

let notifications: unknown[] = [];

vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({
    notifications,
    onReadNotification,
    onReadAllNotifications,
    onRemoveNotification,
    onClearNotifications,
  }),
}));

import { NOTIFICATIONS } from "@orderbook/core/constants/notifications";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { SHELL } from "@/copy/shell";
import { NotificationsPanel } from "./NotificationsPanel";

const T = Date.now();

const entry = (over: Record<string, unknown> = {}) => ({
  id: "n1",
  date: T,
  message: "Order filled",
  description: "0.5 PDEX at 1.20 USDT",
  type: "Success",
  category: "General",
  active: true,
  ...over,
});

const open = async () => {
  render(
    <MemoryRouter>
      <NotificationsPanel />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole("button", { name: /notices/i }));
};

beforeEach(() => {
  notifications = [];
  vi.clearAllMocks();
});

describe("the bell", () => {
  it("puts the unread count in the ACCESSIBLE NAME, not only the badge", async () => {
    // A badge is a coloured dot to a screen reader. The count has to be in the
    // name, or that user does not have the information the sighted one does.
    notifications = [entry({ id: "a" }), entry({ id: "b", date: T - 60_000, message: "Order cancelled" })];
    render(
      <MemoryRouter>
        <NotificationsPanel />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "Notices, 2 unread" })).toBeTruthy();
  });

  it("says none unread rather than showing a zero badge", async () => {
    notifications = [entry({ active: false })];
    render(
      <MemoryRouter>
        <NotificationsPanel />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "Notices, none unread" })).toBeTruthy();
    // A badge reading 0 is a decoration that says nothing.
    expect(screen.queryByText("0")).toBeNull();
  });

  it("counts a two-channel duplicate ONCE", async () => {
    /*
      Learnings 7.2d: the engine publishes every order event to both the
      trade-address and main-address channels and the frontend subscribes to
      both, so one fill arrives twice with different ids. A badge saying 2 for
      one fill is how a user learns to ignore the badge.
    */
    notifications = [entry({ id: "a", date: T }), entry({ id: "b", date: T + 11 })];
    render(
      <MemoryRouter>
        <NotificationsPanel />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "Notices, 1 unread" })).toBeTruthy();
  });
});

describe("the panel", () => {
  it("is closed until asked for", () => {
    notifications = [entry()];
    render(
      <MemoryRouter>
        <NotificationsPanel />
      </MemoryRouter>
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("explains what will appear when it is empty", async () => {
    // Learnings 5.3: an empty state names the reason. "No notifications" alone
    // cannot be told apart from a broken feature.
    await open();
    expect(screen.getByRole("dialog", { name: "Notices" })).toHaveTextContent(SHELL.noNotices);
    // And offers nothing to press, since there is nothing to clear.
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });

  it("lists an event with its detail", async () => {
    notifications = [entry()];
    await open();
    expect(screen.getByText("Order filled")).toBeTruthy();
    expect(screen.getByText("0.5 PDEX at 1.20 USDT")).toBeTruthy();
  });

  it("SHOWS a collapse rather than hiding it", async () => {
    // A fill published twice and a fill that happened twice look identical
    // here, so the collapse is surfaced instead of being a silent claim.
    notifications = [entry({ id: "a", date: T }), entry({ id: "b", date: T + 8 })];
    await open();
    expect(screen.getByText("x2")).toBeTruthy();
  });

  it("shows newest first, whatever order the store was in", async () => {
    /*
      The store's 16-entry cap shifts the wrong end of a newest-first array, so
      after enough pushes the order means nothing. Sorting by date is what makes
      the survivors presentable.
    */
    notifications = [
      entry({ id: "old", date: T - 100_000, message: "Older event" }),
      entry({ id: "new", date: T, message: "Newer event" }),
    ];
    await open();
    const rows = screen.getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(rows[0]).toContain("Newer event");
    expect(rows[1]).toContain("Older event");
  });
});

describe("the actions reach the store", () => {
  it("marks one read", async () => {
    notifications = [entry({ id: "n1" })];
    await open();
    await userEvent.click(screen.getByRole("button", { name: SHELL.noticeAction(SHELL.readNotice, "Order filled", 1, 1) }));
    expect(onReadNotification).toHaveBeenCalledWith("n1");
  });

  it("dismisses one, naming it so the control is not ambiguous", async () => {
    notifications = [entry({ id: "n1" })];
    await open();
    await userEvent.click(screen.getByRole("button", { name: SHELL.noticeAction(SHELL.dismissNotice, "Order filled", 1, 1) }));
    expect(onRemoveNotification).toHaveBeenCalledWith("n1");
  });

  it("marks all read, and offers that only when something is unread", async () => {
    notifications = [entry({ active: false })];
    await open();
    expect(screen.queryByRole("button", { name: "Mark all notices as read" })).toBeNull();
  });

  it("marks all read when something IS unread", async () => {
    notifications = [entry()];
    await open();
    const button = screen.getByRole("button", { name: "Mark all notices as read" });
    expect(button).toHaveAttribute("title", button.getAttribute("aria-label"));
    await userEvent.click(button);
    expect(onReadAllNotifications).toHaveBeenCalled();
  });

  it("clears the list", async () => {
    notifications = [entry()];
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onClearNotifications).toHaveBeenCalled();
  });

  it("offers no Mark read on an already-read entry", async () => {
    notifications = [entry({ active: false })];
    await open();
    // A control that does nothing is the 5.8a defect.
    expect(screen.queryByRole("button", { name: new RegExp("^" + SHELL.readNotice) })).toBeNull();
  });
});

describe("it survives a corrupt store", () => {
  it("renders the empty state rather than crashing on junk", async () => {
    /*
      This list is read from the user's own localStorage. The favourites list
      had exactly this bug: a bare JSON.parse in a provider, so a corrupt value
      did not degrade a feature, it stopped the app rendering - with the bad
      data in the one place the user cannot reach without the app.
    */
    notifications = [null, "nope", 42, {}, { message: "" }] as unknown[];
    await open();
    expect(screen.getByRole("dialog", { name: "Notices" })).toHaveTextContent(SHELL.noNotices);
  });

  it("does not crash when notifications is not an array at all", () => {
    notifications = undefined as unknown as unknown[];
    expect(() =>
      render(
        <MemoryRouter>
          <NotificationsPanel />
        </MemoryRouter>
      )
    ).not.toThrow();
  });

  it("shows no time rather than a plausible wrong one", async () => {
    // Learnings 1.4. An entry whose timestamp was lost gets no time, not
    // "just now" - which here would be a claim about when an order filled.
    notifications = [entry({ date: "nonsense" })];
    await open();
    expect(screen.getByText("Order filled")).toBeTruthy();
    expect(screen.queryByText(/just now|ago/i)).toBeNull();
  });

  it("says when each notice came, in words", async () => {
    notifications = [
      entry({ id: "a", message: "First" }),
      entry({ id: "b", message: "Second", date: T - 5 * 60_000 }),
      entry({ id: "c", message: "Third", date: T - 3 * 3_600_000 }),
    ];
    await open();
    const rows = screen.getAllByRole("listitem");
    ["Just now", "5 min ago", "3 hours ago"].forEach((when, i) => expect(within(rows[i]).getByText(when)).toBeInTheDocument());
  });
});

it("shows an exact closed partial trade beside a stored older notice", async () => {
  const old = entry({ id: "old", message: "An older notice", date: T - 60000 });
  const closed = NOTIFICATIONS.filledOrder({
    type: "LIMIT", side: "Ask", quantity: "9007199254740993.02", filledQuantity: "9007199254740993.01",
    market: { baseAsset: { ticker: "PDEX" }, quoteAsset: { ticker: "USDT" } },
  } as never);
  notifications = [old, entry({ ...closed, id: "new" })];
  await open();
  expect(screen.getByText("An older notice")).toBeVisible();
  expect(screen.getByText("Sell at your price: Part done")).toBeVisible();
  expect(screen.getByText(/9007199254740993\.01 of 9007199254740993\.02 PDEX/)).toHaveTextContent("0.01 PDEX was cancelled");
  expect(screen.getByRole("link", { name: SHELL.noticeAction(SHELL.openNotice, closed.message, 1, 2) })).toHaveClass("text-text", "underline");
  expect(screen.getByRole("link", { name: SHELL.noticeAction(SHELL.openNotice, closed.message, 1, 2) })).toHaveAttribute("href", historyLink(HISTORY_TAB.orders));
});

it("keeps unread numbers dark on the amber badge", () => {
  notifications = [entry()];
  render(<MemoryRouter><NotificationsPanel /></MemoryRouter>);
  const bell = screen.getByRole("button", { name: "Notices, 1 unread" });
  expect(within(bell).getByText("1")).toHaveClass("bg-attention", "text-on-attention");
});

it.each([
  ["Attention", "bg-attention"], ["Loading", "bg-attention"], ["Information", "bg-info"],
  ["Success", "bg-success"], ["Error", "bg-failure"],
])("shows the %s dot with the notice text", async (type, color) => {
  notifications = [entry({ type, message: "Check your saved request" })];
  await open();
  const row = screen.getByText("Check your saved request").closest("li")!;
  expect(row.querySelector("span[aria-hidden=true]")).toHaveClass(color);
});

it("keeps keyboard focus in Notices until Escape without reading or clearing anything", async () => {
  notifications = [entry()];
  await open();
  const dialog = screen.getByRole("dialog", { name: SHELL.notices });
  const close = within(dialog).getByRole("button", { name: SHELL.closeNotices });
  expect.soft(close).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(within(dialog).getByRole("button", { name: SHELL.markAllRead })).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(dialog).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: SHELL.noticesUnread(1) })).toHaveFocus();
  expect(onReadAllNotifications).not.toHaveBeenCalled();
  expect(onReadNotification).not.toHaveBeenCalled();
  expect(onClearNotifications).not.toHaveBeenCalled();
});

it("keeps the count, time and actions as readable as the grouped notice", async () => {
  const href = historyLink(HISTORY_TAB.orders);
  notifications = [entry({ href }), entry({ id: "n2", date: T + 8, href })];
  await open();
  const row = within(screen.getByRole("listitem"));
  for (const item of [
    screen.getByText("1"), row.getByText("x2"), row.getByText(SHELL.noticeJustNow),
    row.getByRole("link", { name: SHELL.noticeAction(SHELL.openNotice, "Order filled", 1, 1) }),
    row.getByRole("button", { name: SHELL.noticeAction(SHELL.readNotice, "Order filled", 1, 1) }),
  ]) expect.soft(item).toHaveClass("text-xs");
  expect(onReadNotification).not.toHaveBeenCalled();
  expect(onRemoveNotification).not.toHaveBeenCalled();
});

it("groups a fill quantity even when the chain supplies a lowercase ticker", async () => {
  const quantity = "12345678901234567890.125";
  const closed = NOTIFICATIONS.filledOrder({
    type: "LIMIT", side: "Ask", quantity, filledQuantity: quantity,
    market: { baseAsset: { ticker: "native" }, quoteAsset: { ticker: "USDT" } },
  } as never);
  notifications = [entry(closed)];
  await open();
  const detail = screen.getByText(quantity + " native traded in native/USDT.");
  expect(detail.textContent).toBe(closed.description);
  expect(detail.querySelectorAll("wbr")).toHaveLength(7);
});
