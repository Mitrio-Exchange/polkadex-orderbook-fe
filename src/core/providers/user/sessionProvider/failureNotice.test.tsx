import { render } from "@testing-library/react";
import { SHELL } from "@/copy/shell";
import { SessionProvider } from "./provider";

const seen = vi.hoisted(() => ({ error: vi.fn(), broken: false }));
vi.mock("date-fns", () => ({
  // The reducer reads the month once as it loads. Only the later read fails.
  startOfMonth: (d: Date) => { if (seen.broken) throw new Error("Invalid time value"); return d; }, endOfDay: (d: Date) => d,
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onHandleError: seen.error }) }));
vi.mock("../profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "wallet" } }) }));

it("shows a plain sentence, never the error's own words", () => {
  seen.broken = true;
  render(<SessionProvider><span /></SessionProvider>);
  expect(seen.error).toHaveBeenCalledWith(SHELL.loadFailed);
  expect(JSON.stringify(seen.error.mock.calls)).not.toContain("Invalid time value");
});
