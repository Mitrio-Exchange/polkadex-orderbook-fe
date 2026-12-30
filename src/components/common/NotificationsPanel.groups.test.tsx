import { StrictMode, useEffect } from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  getNotifications,
  notificationKey,
  setNotifications,
  setRemoteAnnouncements,
  SettingProvider,
  useSettingsProvider,
  type Notification,
} from "@orderbook/core/providers/public/settings";
import { SHELL } from "@/copy/shell";
import { DUPLICATE_WINDOW_MS } from "@/lib/notify/notificationLog";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { NotificationsPanel } from "./NotificationsPanel";

const owner = "sample-account";
const other = "other-account";
const time = Date.now();
const newest: Notification = {
  id: "latest", type: "Success", category: "General", active: true, date: time,
  message: "Order filled", description: "0.5 PDEX at 1.20 USDT", href: historyLink(HISTORY_TAB.orders),
};
const earlier = { ...newest, id: "earlier", date: time - 10 };
const separate = { ...newest, id: "previous", date: time - DUPLICATE_WINDOW_MS - 100 };
const unrelated = { ...newest, id: "other", message: "Another update", date: time - 50 };

const fillAction = (action: string, position: number, total: number) =>
  SHELL.noticeAction(action, newest.message, position, total);

function PanelForAccount() {
  const { onNotificationAccountChanged } = useSettingsProvider();
  const { pathname, search } = useLocation();
  useEffect(() => onNotificationAccountChanged(owner), [onNotificationAccountChanged]);
  return <>
    <NotificationsPanel />
    <output>{pathname + search}</output>
  </>;
}

function mountPanel() {
  return render(
    <MemoryRouter>
      <SettingProvider defaultToast={{ onError: vi.fn(), onSuccess: vi.fn() }}>
        <PanelForAccount />
      </SettingProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  setNotifications([newest, earlier, unrelated, separate], owner);
  setNotifications([newest, earlier], other);
});

afterEach(() => {
  vi.restoreAllMocks();
  setRemoteAnnouncements([]);
  localStorage.clear();
  vi.unstubAllGlobals();
});

it.each(["read", "view", "dismiss"] as const)("applies %s to exactly the displayed group and persists it", async action => {
  const user = userEvent.setup();
  const panel = mountPanel();
  const bell = await screen.findByRole("button", { name: SHELL.noticesUnread(3) });
  await user.tab();
  expect(bell).toHaveFocus();
  await user.keyboard("{Enter}");
  const grouped = within(screen.getByText("x2").closest("li")!);
  expect(grouped.getByText(newest.message)).toBeVisible();
  expect(getNotifications(owner)).toEqual([newest, earlier, unrelated, separate]);

  if (action === "view") {
    await user.click(grouped.getByRole("link", { name: fillAction(SHELL.openNotice, 1, 3) }));
    expect(screen.getByRole("status")).toHaveTextContent(newest.href!);
    expect(screen.queryByRole("dialog")).toBeNull();
  } else {
    const name = fillAction(action === "read" ? SHELL.readNotice : SHELL.dismissNotice, 1, 3);
    const button = grouped.getByRole("button", { name });
    if (action === "read") {
      await user.tab();
      await user.tab();
      expect(button).toHaveFocus();
      await user.keyboard("{Enter}");
    } else {
      await user.pointer([{ keys: "[TouchA]", target: button }]);
    }
  }

  const remaining = action === "dismiss" ? [] : [newest, earlier].map(n => ({ ...n, active: false }));
  expect.soft(getNotifications(owner)).toEqual([...remaining, unrelated, separate]);
  expect(getNotifications(other)).toEqual([newest, earlier]);
  expect.soft(bell).toHaveAccessibleName(SHELL.noticesUnread(2));
  panel.unmount();
  mountPanel();
  const reopened = await screen.findByRole("button", { name: SHELL.noticesUnread(2) });
  await user.click(reopened);
  expect(screen.getAllByRole("listitem")).toHaveLength(action === "dismiss" ? 2 : 3);
  if (action !== "dismiss") {
    const row = within(screen.getByText("x2").closest("li")!);
    expect(row.queryByRole("button", { name: new RegExp("^" + SHELL.readNotice) })).toBeNull();
  }
  await user.keyboard("{Escape}");
  expect(reopened).toHaveFocus();
});

it("marks a group read even when the newest copy has already been read", async () => {
  setNotifications([{ ...newest, active: false }, earlier], owner);
  const user = userEvent.setup();
  mountPanel();
  const bell = await screen.findByRole("button", { name: SHELL.noticesUnread(1) });
  await user.click(bell);
  await user.click(screen.getByRole("button", { name: fillAction(SHELL.readNotice, 1, 1) }));
  expect(bell).toHaveAccessibleName(SHELL.noticesRead);
  expect(getNotifications(owner)).toEqual([newest, earlier].map(n => ({ ...n, active: false })));
  expect(screen.queryByRole("button", { name: new RegExp("^" + SHELL.readNotice) })).toBeNull();
});

it.each(["read", "dismiss"] as const)("does not %s a different event with the same legacy ID or a copy that arrived after render", async action => {
  const collision = { ...unrelated, id: earlier.id, date: earlier.date };
  const outside = { ...separate, id: newest.id };
  const late = { ...newest, id: "late", date: time + 2 };
  setNotifications([newest, earlier, collision, outside], owner);
  const user = userEvent.setup();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(3) }));
  const row = within(screen.getByText("x2").closest("li")!);
  // A different tab added another copy since this panel was drawn.
  setNotifications([late, newest, earlier, collision, outside], owner);
  const write = vi.spyOn(Storage.prototype, "setItem");
  const name = fillAction(action === "read" ? SHELL.readNotice : SHELL.dismissNotice, 1, 3);
  await user.click(row.getByRole("button", { name }));
  const acted = action === "read" ? [newest, earlier].map(n => ({ ...n, active: false })) : [];
  expect.soft(getNotifications(owner)).toEqual([late, ...acted, collision, outside]);
  expect(write).toHaveBeenCalledTimes(1);
  expect(getNotifications(other)).toEqual([newest, earlier]);
});

it("dismisses both published copies permanently while leaving other notices available", async () => {
  const pair = [newest, earlier].map(n => ({ ...n, category: "Announcements" as const }));
  setRemoteAnnouncements(pair);
  setNotifications([unrelated], owner);
  const user = userEvent.setup();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(2) }));
  await user.click(screen.getByRole("button", { name: fillAction(SHELL.dismissNotice, 1, 2) }));
  setRemoteAnnouncements(pair);
  expect(getNotifications(owner)).toEqual([unrelated]);
  expect(screen.queryByText(newest.message)).toBeNull();
});

it("does not consume events on passive inspection and preserves the explicit all actions", async () => {
  const user = userEvent.setup();
  mountPanel();
  const bell = await screen.findByRole("button", { name: SHELL.noticesUnread(3) });
  const saved = getNotifications(owner);
  await user.click(bell);
  await user.tab();
  await user.tab();
  await user.keyboard("{Escape}");
  expect(bell).toHaveFocus();
  expect(getNotifications(owner)).toEqual(saved);
  await user.click(bell);
  await user.click(screen.getByRole("button", { name: SHELL.markAllRead }));
  expect(bell).toHaveAccessibleName(SHELL.noticesRead);
  expect(getNotifications(owner)).toEqual(saved.map(n => ({ ...n, active: false })));
  await user.click(screen.getByRole("button", { name: SHELL.clearNotices }));
  expect(screen.getByText(SHELL.noNotices)).toBeVisible();
  expect(getNotifications(owner)).toEqual([]);
  expect(getNotifications(other)).toEqual([newest, earlier]);
});

it("keeps a single event separate when an older store reuses its ID", async () => {
  const otherEvent = { ...unrelated, id: newest.id };
  setNotifications([newest, otherEvent], owner);
  const user = userEvent.setup();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(2) }));
  await user.click(screen.getByRole("button", { name: fillAction(SHELL.dismissNotice, 1, 2) }));
  expect(getNotifications(owner)).toEqual([otherEvent]);
});

it.each(["read", "dismiss"] as const)("ignores a stale %s after the wallet changes", async action => {
  let settings!: ReturnType<typeof useSettingsProvider>;
  function Consumer() {
    settings = useSettingsProvider();
    return null;
  }
  render(<SettingProvider defaultToast={{ onError: vi.fn(), onSuccess: vi.fn() }}>
    <Consumer />
  </SettingProvider>);
  act(() => settings.onNotificationAccountChanged(owner));
  const stale = action === "read" ? settings.onReadNotification : settings.onRemoveNotification;
  act(() => settings.onNotificationAccountChanged(other));
  act(() => stale(newest.id));
  expect(settings.notifications).toEqual([newest, earlier]);
  expect(getNotifications(other)).toEqual([newest, earlier]);
  expect(getNotifications(owner)).toEqual([newest, earlier, unrelated, separate]);
});

it.each(["read", "dismiss"] as const)("keeps %s scoped to the source when a legacy ID trims to another ID", async action => {
  const padded = { ...newest, id: " other " };
  setNotifications([padded, unrelated], owner);
  const user = userEvent.setup();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(2) }));
  const row = within(screen.getByText(padded.message).closest("li")!);
  const name = fillAction(action === "read" ? SHELL.readNotice : SHELL.dismissNotice, 1, 2);
  await user.click(row.getByRole("button", { name }));
  expect(getNotifications(owner)).toEqual(action === "read" ? [{ ...padded, active: false }, unrelated] : [unrelated]);
});

it.each(["read all", "clear all"] as const)("ignores a stale %s after the wallet changes", async action => {
  let settings!: ReturnType<typeof useSettingsProvider>;
  function Consumer() {
    settings = useSettingsProvider();
    return null;
  }
  render(<SettingProvider defaultToast={{ onError: vi.fn(), onSuccess: vi.fn() }}>
    <Consumer />
  </SettingProvider>);
  act(() => settings.onNotificationAccountChanged(owner));
  const stale = action === "read all" ? settings.onReadAllNotifications : settings.onClearNotifications;
  act(() => settings.onNotificationAccountChanged(other));
  act(() => stale());
  expect(settings.notifications).toEqual([newest, earlier]);
  expect(getNotifications(other)).toEqual([newest, earlier]);
  expect(getNotifications(owner)).toEqual([newest, earlier, unrelated, separate]);
});

it.each(["read", "dismiss"] as const)("can %s both copies when one stored link is malformed", async action => {
  const malformed = { ...earlier, href: {} };
  localStorage.setItem(notificationKey(owner), JSON.stringify([newest, malformed, unrelated]));
  const user = userEvent.setup();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(2) }));
  const row = within(screen.getByText("x2").closest("li")!);
  const name = fillAction(action === "read" ? SHELL.readNotice : SHELL.dismissNotice, 1, 2);
  await user.click(row.getByRole("button", { name }));
  const acted = action === "read" ? [newest, malformed].map(n => ({ ...n, active: false })) : [];
  expect(getNotifications(owner)).toEqual([...acted, unrelated]);
});

it("keeps published General copies dismissed even after a read and feed refresh", async () => {
  setRemoteAnnouncements([newest, earlier]);
  setNotifications([unrelated], owner);
  const user = userEvent.setup();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(2) }));
  const row = within(screen.getByText("x2").closest("li")!);
  await user.click(row.getByRole("button", { name: fillAction(SHELL.readNotice, 1, 2) }));
  await user.click(row.getByRole("button", { name: fillAction(SHELL.dismissNotice, 1, 2) }));
  setRemoteAnnouncements([newest, earlier]);
  expect(getNotifications(owner)).toEqual([unrelated]);
});

it("does not dismiss a different publication with a stored event's ID", async () => {
  const published = { ...unrelated, id: earlier.id };
  setRemoteAnnouncements([published]);
  setNotifications([newest, earlier], owner);
  const user = userEvent.setup();
  const panel = mountPanel();
  const bell = await screen.findByRole("button", { name: SHELL.noticesUnread(1) });
  await user.click(bell);
  await user.click(screen.getByRole("button", { name: fillAction(SHELL.dismissNotice, 1, 1) }));
  expect(getNotifications(owner)).toEqual([published]);
  expect.soft(bell).toHaveAccessibleName(SHELL.noticesUnread(1));
  expect.soft(screen.queryByText(published.message)).toBeVisible();
  await user.keyboard("{Escape}");
  await user.click(bell);
  expect.soft(screen.queryByText(published.message)).toBeVisible();
  panel.unmount();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(1) }));
  expect(screen.getByText(published.message)).toBeVisible();
});

it("consumes only as many identical copies as were displayed", async () => {
  setNotifications([newest, newest], owner);
  const user = userEvent.setup();
  mountPanel();
  await user.click(await screen.findByRole("button", { name: SHELL.noticesUnread(1) }));
  expect(screen.getByText("x2")).toBeVisible();
  setNotifications([newest, newest, newest], owner);
  await user.click(screen.getByRole("button", { name: fillAction(SHELL.dismissNotice, 1, 1) }));
  expect(getNotifications(owner)).toEqual([newest]);
});

it("applies one dismissal only once under StrictMode if an identical copy arrived later", async () => {
  setNotifications([newest, newest], owner);
  const user = userEvent.setup();
  render(
    <StrictMode>
      <MemoryRouter>
        <SettingProvider defaultToast={{ onError: vi.fn(), onSuccess: vi.fn() }}>
          <PanelForAccount />
        </SettingProvider>
      </MemoryRouter>
    </StrictMode>
  );
  const bell = await screen.findByRole("button", { name: SHELL.noticesUnread(1) });
  await user.click(bell);
  expect(screen.getByText("x2")).toBeVisible();
  setNotifications([newest, newest, newest], owner);
  const write = vi.spyOn(Storage.prototype, "setItem");
  await user.click(screen.getByRole("button", { name: fillAction(SHELL.dismissNotice, 1, 1) }));
  expect.soft(write).toHaveBeenCalledTimes(1);
  expect.soft(getNotifications(owner)).toEqual([newest]);
  expect.soft(bell).toHaveAccessibleName(SHELL.noticesUnread(1));
  expect(screen.getByText(newest.message)).toBeVisible();
  expect(screen.queryByText("x2")).toBeNull();
});

it("offers optional breaks inside the stored fill and transfer without rewriting their text", async () => {
  const description = "12345678901234567890.125 PDEX at 1.20 USDT";
  const message = "Add funds: 123456789.000001 PDEX";
  // Storage drops an empty string. Legacy whitespace survives until log normalization.
  const notices = [{ ...newest, description }, { ...earlier, description }, { ...unrelated, message, description: " " }];
  setNotifications(notices, owner);
  mountPanel();
  await userEvent.click(await screen.findByRole("button", { name: SHELL.noticesUnread(2) }));
  const grouped = screen.getByText("x2").closest("li")!;
  const detail = grouped.querySelector("p")!;
  const transfer = screen.getAllByRole("listitem").find(row => row !== grouped)!;
  const title = within(transfer).getByText(message);
  for (const [element, text, breaks] of [[detail, description, 7], [title, message, 4]] as const) {
    expect(element.textContent).toBe(text);
    expect(element.querySelectorAll("wbr")).toHaveLength(breaks);
    expect(element.querySelector("[aria-hidden]")).toBeNull();
    expect(element).not.toHaveAttribute("aria-hidden");
    expect(element).not.toHaveAttribute("aria-label");
  }
  expect(transfer.querySelector("p")).toBeNull();
  expect(within(grouped).getByRole("link")).toHaveAttribute("href", newest.href);
  expect(getNotifications(owner)).toEqual(notices);
});

it("identifies repeated titles by displayed position across grouped, read and unlinked rows", async () => {
  const read = { ...separate, active: false };
  const unlinked = { ...unrelated, href: undefined, message: newest.message, description: "A separate event" };
  const notices = [newest, earlier, unlinked, read];
  setNotifications(notices, owner);
  const user = userEvent.setup();
  mountPanel();
  const bell = await screen.findByRole("button", { name: SHELL.noticesUnread(2) });
  await user.click(bell);
  const [group, single, older] = screen.getAllByRole("listitem");
  expect(within(group).getByText("x2")).toBeVisible();
  expect(within(group).getByRole("link")).toHaveAccessibleName(fillAction(SHELL.openNotice, 1, 3));
  expect(within(single).queryByRole("link")).toBeNull();
  expect(within(older).getByRole("link")).toHaveAccessibleName(fillAction(SHELL.openNotice, 3, 3));
  expect(within(older).queryByRole("button", { name: new RegExp("^" + SHELL.readNotice) })).toBeNull();
  const mark = within(single).getByRole("button", { name: fillAction(SHELL.readNotice, 2, 3) });
  await user.tab();
  expect(within(group).getByRole("link")).toHaveFocus();
  await user.tab();
  expect(within(group).getByRole("button", { name: fillAction(SHELL.readNotice, 1, 3) })).toHaveFocus();
  await user.tab();
  expect(within(group).getByRole("button", { name: fillAction(SHELL.dismissNotice, 1, 3) })).toHaveFocus();
  await user.tab();
  expect(mark).toHaveFocus();
  expect(getNotifications(owner)).toEqual(notices);
  await user.keyboard("{Enter}");
  expect(screen.getByRole("dialog")).toHaveFocus();
  expect(bell).toHaveAccessibleName(SHELL.noticesUnread(1));
  expect(getNotifications(owner)).toEqual([newest, earlier, { ...unlinked, active: false }, read]);
  expect(getNotifications(other)).toEqual([newest, earlier]);
  await user.click(within(single).getByRole("button", { name: fillAction(SHELL.dismissNotice, 2, 3) }));
  expect(within(group).getByRole("link")).toHaveAccessibleName(fillAction(SHELL.openNotice, 1, 2));
  expect(screen.getAllByRole("link")[1]).toHaveAccessibleName(fillAction(SHELL.openNotice, 2, 2));
  await user.keyboard("{Escape}");
  expect(bell).toHaveFocus();
});

it("keeps the visible action first and gives only multi-row notices a position", () => {
  for (const action of [SHELL.openNotice, SHELL.readNotice, SHELL.dismissNotice]) {
    const single = SHELL.noticeAction(action, newest.message, 1, 1);
    const middle = SHELL.noticeAction(action, newest.message, 2, 3);
    for (const name of [single, middle]) {
      expect(name.startsWith(action)).toBe(true);
      expect(name).toContain(newest.message);
    }
    expect(single).not.toMatch(/\d/);
    expect(middle.match(/\d+/g)).toEqual(["2", "3"]);
  }
});
