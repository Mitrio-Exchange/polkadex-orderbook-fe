import { act, render, screen } from "@testing-library/react";
import { format } from "date-fns";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SessionProvider } from "./provider";
import { useSessionProvider } from "./useSessionProvider";

const settings = vi.hoisted(() => ({ onHandleError: () => {} }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => settings }));
vi.mock("../profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "wallet" } }) }));

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const time = (date: Date) => format(date, "yyyy-MM-dd HH:mm:ss");
function Dates() {
  const { dateFrom, dateTo, dispatchUserSessionData } = useSessionProvider();
  return <button onClick={() => dispatchUserSessionData({ dateFrom: at(5, 0), dateTo: new Date(2026, 11, 6, 23, 59, 59, 999) })}>{time(dateFrom)} to {time(dateTo)}</button>;
}
const shown = () => screen.getByRole("button").textContent;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(at(30, 23, 50)); });
afterEach(() => vi.useRealTimers());

it("goes on with the day, and with the month", () => {
  render(<SessionProvider><Dates /></SessionProvider>);
  expect(shown()).toBe("2026-12-01 00:00:00 to 2026-12-30 23:59:59");
  act(() => { vi.advanceTimersByTime(11 * 60_000); });
  expect(shown()).toBe("2026-12-01 00:00:00 to 2026-12-31 23:59:59");
  act(() => { vi.advanceTimersByTime(24 * 60 * 60_000); });
  expect(shown()).toBe("2027-01-01 00:00:00 to 2027-01-01 23:59:59");
});
it.each(["focus", "visibilitychange"])("looks again on %s, because a sleeping device misses midnight", event => {
  render(<SessionProvider><Dates /></SessionProvider>);
  vi.setSystemTime(at(31, 9));
  act(() => { (event === "focus" ? window : document).dispatchEvent(new Event(event)); });
  expect(shown()).toBe("2026-12-01 00:00:00 to 2026-12-31 23:59:59");
});
it("goes on although the clock was set back a little before midnight", () => {
  render(<SessionProvider><Dates /></SessionProvider>);
  act(() => { vi.advanceTimersByTime(9 * 60_000); });
  vi.setSystemTime(at(30, 23, 57));
  act(() => { vi.advanceTimersByTime(5 * 60_000); });
  expect(shown()).toBe("2026-12-01 00:00:00 to 2026-12-31 23:59:59");
});
it("still goes on after the usual dates were applied once more", () => {
  function Same() {
    const { dateFrom, dateTo, dispatchUserSessionData } = useSessionProvider();
    return <button onClick={() => dispatchUserSessionData({ dateFrom: new Date(dateFrom), dateTo: new Date(dateTo) })}>{time(dateFrom)} to {time(dateTo)}</button>;
  }
  render(<SessionProvider><Same /></SessionProvider>);
  act(() => screen.getByRole("button").click());
  act(() => { vi.advanceTimersByTime(11 * 60_000); });
  expect(shown()).toBe("2026-12-01 00:00:00 to 2026-12-31 23:59:59");
});
it("keeps the dates the user chose", () => {
  render(<SessionProvider><Dates /></SessionProvider>);
  act(() => screen.getByRole("button").click());
  const chosen = "2026-12-05 00:00:00 to 2026-12-06 23:59:59";
  expect(shown()).toBe(chosen);
  act(() => { vi.advanceTimersByTime(25 * 60 * 60_000); window.dispatchEvent(new Event("focus")); });
  expect(shown()).toBe(chosen);
});
