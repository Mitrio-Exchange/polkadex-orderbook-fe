import { useEffect } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  getNotifications,
  setNotifications,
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
    await user.click(grouped.getByRole("link", { name: SHELL.openNotice }));
    expect(screen.getByRole("status")).toHaveTextContent(newest.href!);
    expect(screen.queryByRole("dialog")).toBeNull();
  } else {
    const name = action === "read" ? SHELL.readNotice : SHELL.dismissNotice(newest.message);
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
    expect(row.queryByRole("button", { name: SHELL.readNotice })).toBeNull();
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
  await user.click(screen.getByRole("button", { name: SHELL.readNotice }));
  expect(bell).toHaveAccessibleName(SHELL.noticesRead);
  expect(getNotifications(owner)).toEqual([newest, earlier].map(n => ({ ...n, active: false })));
  expect(screen.queryByRole("button", { name: SHELL.readNotice })).toBeNull();
});
