import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DevicePermissions } from "./DevicePermissions";
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";
import type { DeviceScope } from "@orderbook/core/utils/orderbookService/venue/deviceAccess";

const scope: DeviceScope = { markets: ["native_local:7"], perOrder: "1000000001", rolling: "5000000000", expiresAt: "9000" };
const assets = [{ id: "native", ticker: "PDEX", name: "Polkadex", decimal: 12 }, { id: "local:7", ticker: "USDT", name: "Tether", decimal: 6 }];
const open = (s: DeviceScope | null = scope, block = "1000", coins = assets) => render(<DevicePermissions scope={s} block={block} dailyWindow="7200" assets={coins} />);

describe("installed device permissions", () => {
  it("names the disclosure during a single key import without adding an address", () => {
    open();
    expect(screen.getByText(T.details, { selector: "summary" })).toHaveAccessibleName(T.details);
  });

  it("activates once on release if the touch highlight expires while Space is down", () => {
    open();
    const summary = screen.getByText(T.details);
    const details = summary.closest("details")!;
    const active = vi.spyOn(summary, "matches").mockReturnValue(true);
    summary.click();
    expect(fireEvent.keyDown(summary, { key: " " })).toBe(false);
    active.mockReturnValue(false);
    expect(fireEvent.keyDown(summary, { key: " ", repeat: true })).toBe(false);
    expect(details.open).toBe(true);
    expect(fireEvent.keyUp(summary, { key: " " })).toBe(false);
    expect(details.open).toBe(false);
    expect(fireEvent.keyUp(summary, { key: " " })).toBe(true);
    expect(details.open).toBe(false);
    active.mockRestore();
  });

  it.each(["blur", "Escape", "click"])("cancels a pending Space activation on %s", action => {
    open();
    const summary = screen.getByText(T.details);
    const active = vi.spyOn(summary, "matches").mockReturnValue(true);
    expect(fireEvent.keyDown(summary, { key: " " })).toBe(false);
    if (action === "blur") fireEvent.blur(summary);
    if (action === "Escape") fireEvent.keyDown(summary, { key: "Escape" });
    if (action === "click") summary.click();
    expect(fireEvent.keyDown(summary, { key: " ", repeat: true })).toBe(false);
    expect(fireEvent.keyUp(summary, { key: " " })).toBe(false);
    expect(summary.closest("details")!.open).toBe(action === "click");
    expect(fireEvent.keyUp(summary, { key: " " })).toBe(true);
    active.mockRestore();
  });

  it("leaves ordinary keyboard use, composition and shortcuts to the browser", () => {
    open();
    const summary = screen.getByText(T.details);
    const active = vi.spyOn(summary, "matches").mockReturnValue(false);
    expect(fireEvent.keyDown(summary, { key: " " })).toBe(true);
    active.mockReturnValue(true);
    for (const event of [{ key: "Enter" }, { key: " ", isComposing: true }, { key: " ", metaKey: true },
      { key: " ", ctrlKey: true }, { key: " ", altKey: true }, { key: " ", repeat: true }]) {
      expect(fireEvent.keyDown(summary, event)).toBe(true);
    }
    expect(fireEvent.keyUp(summary, { key: " " })).toBe(true);
    expect(summary.closest("details")!.open).toBe(false);
    active.mockRestore();
  });

  it("groups each imported limit with its own value in the summary and Network details", () => {
    open();
    screen.getByText(T.details).click();
    for (const [label, value] of [
      [T.perOrder, "1,000.000001 USDT"], [T.rolling, "5,000 USDT"],
      [T.rawPerOrder, "1000000001"], [T.rawRolling, "5000000000"],
    ]) {
      const term = screen.getByText(label, { selector: "dt" });
      const definition = screen.getByText(value, { selector: "dd" });
      expect(term.closest("dl")).toBe(definition.closest("dl"));
      expect(Array.from(term.parentElement!.children)).toEqual([term, definition]);
    }
  });

  it("shows exact limits in the price coin and never guesses remaining usage", () => {
    open();
    expect(screen.getByText("PDEX / USDT")).toBeInTheDocument();
    expect(screen.getByText("1,000.000001 USDT")).toBeInTheDocument();
    expect(screen.getByText("5,000 USDT")).toBeInTheDocument();
    expect(screen.getByText(T.expires)).toHaveTextContent(/network height/i);
    expect(screen.getByText(T.window("7,200"))).toHaveTextContent(/7,200.*network height/i);
    expect(screen.getByText(T.remainingUnknown)).toBeInTheDocument();
    expect(screen.getByText(T.windowUnknown)).toBeInTheDocument();
  });
  it.each(["8999", "9000", "9001"])("uses the inclusive expiry boundary at %s", (block) => {
    open(scope, block);
    expect(screen.getByText(BigInt(block) >= 9000n ? T.expired : T.notExpired)).toBeInTheDocument();
  });
  it.each([
    [null, "1000", T.noCaps],
    [scope, "9000", T.expired],
    [scope, "9001", T.expired],
  ] as const)("marks uncapped or expired permissions with a written caution at %s, block %s", (permissions, block, message) => {
    open(permissions, block);
    const caution = screen.getByText(message);
    expect(caution).toBeVisible();
    expect.soft(caution).toHaveClass("text-text", "border-l-2", "border-attention/45");
    expect.soft(caution).not.toHaveClass("text-accent-2");
  });

  it("keeps an active time limit neutral just before expiry", () => {
    open(scope, "8999");
    const active = screen.getByText(T.notExpired);
    expect(active).toHaveClass("text-muted");
    expect(active).not.toHaveClass("border-attention/45");
    expect(screen.queryByText(T.expired)).not.toBeInTheDocument();
    expect(screen.queryByText(T.noCaps)).not.toBeInTheDocument();
  });

  it("does not round a u64 expiry or a u128 cap", () => {
    open({ ...scope, perOrder: "340282366920938463463374607431768211455", expiresAt: "18446744073709551615" });
    expect(screen.getByText("340,282,366,920,938,463,463,374,607,431,768.211455 USDT")).toBeInTheDocument();
    expect(screen.getByText("18,446,744,073,709,551,615")).toBeInTheDocument();
  });
  it.each([null, { markets: [], perOrder: null, rolling: null, expiresAt: null }])("makes all-pair, uncapped access explicit: %j", (s) => {
    open(s);
    expect(screen.getByText(T.allPairs)).toBeInTheDocument();
    expect(screen.getByText(T.noCaps)).toBeInTheDocument();
    expect(screen.getAllByText(T.noLimit).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(T.noEnd)).toBeInTheDocument();
    expect(screen.queryByText(T.remainingUnknown)).not.toBeInTheDocument();
  });
  it("preserves zero caps instead of treating them as unlimited", () => {
    open({ ...scope, perOrder: "0", rolling: "0" });
    expect(screen.getAllByText("0 USDT")).toHaveLength(2);
    expect(screen.queryByText(T.noLimit)).not.toBeInTheDocument();
  });
  it("shows raw units for unknown coins without guessing decimals", () => {
    open(scope, "1000", []);
    expect(screen.getByText("native / local:7")).toBeInTheDocument();
    expect(screen.getByText(T.rawUnits("1,000,000,001"))).toBeInTheDocument();
    expect(screen.getByText(T.unitUnknown)).toBeInTheDocument();
  });
  it.each([[], ["native_local:7", "local:7_native"]].map((markets) => ({ markets })))("does not turn a shared raw-unit cap into one coin total: %j", ({ markets }) => {
    open({ ...scope, markets });
    expect(screen.getByText(T.rawUnits("1,000,000,001"))).toBeInTheDocument();
    expect(screen.getByText(T.sharedUnits)).toBeInTheDocument();
    expect(screen.queryByText("1,000.000001 USDT")).not.toBeInTheDocument();
  });
});
