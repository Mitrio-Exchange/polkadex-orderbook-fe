import { describe, expect, it } from "vitest";
import { initialDemo, runDemo, readDemo, type DemoCommand, type DemoState } from "./venue";

const add: DemoCommand = { action: "add", coin: "USDT", amount: "60", outcome: "fill" };
const buy: DemoCommand = { action: "buy", coin: "USDT", amount: "20", outcome: "fill" };
function apply(state: DemoState, command: DemoCommand) {
  const result = runDemo(state, command);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}
const funded = () => apply(initialDemo(), add);

describe("the practice venue", () => {
  it("moves exact amounts between the demo wallet and exchange through all four tasks", () => {
    const start = initialDemo();
    const funds = apply(start, add);
    expect(start.wallet.USDT).toBe(10000n);
    expect(funds.wallet.USDT).toBe(4000n);
    const bought = apply(funds, buy);
    expect(bought.ready).toEqual({ PDEX: 1000n, USDT: 4000n });
    const sold = apply(bought, { action: "sell", coin: "PDEX", amount: "2.35", outcome: "fill" });
    expect(sold.ready).toEqual({ PDEX: 765n, USDT: 4470n });
    const sent = apply(sold, { action: "send", coin: "PDEX", amount: "1.25", outcome: "fill" });
    expect(sent.wallet.PDEX).toBe(start.wallet.PDEX + 125n);
    expect(sent.ready.PDEX).toBe(640n);
  });
  it.each(["", "0", "-1", "1e2", "0.001", "9007199254740993.01"])("refuses invalid or unfunded amounts %s before changing funds", amount => {
    expect(runDemo(initialDemo(), { ...add, amount }).ok).toBe(false);
    expect(runDemo(funded(), { ...buy, amount }).ok).toBe(false);
  });
  it("never spends an odd spare cent or unfilled part of the reviewed budget", () => {
    const state = apply(funded(), { ...buy, amount: "10.03", outcome: "part" });
    expect(state.ready).toEqual({ PDEX: 250n, USDT: 5500n });
    expect(state.last).toMatch(/2.5 PDEX/);
    expect(state.last).toMatch(/5 USDT/);
    expect(state.last).toMatch(/rest/i);
    const tiny = runDemo(funded(), { ...buy, amount: "0.01" });
    expect(tiny).toEqual({ ok: false, error: "This amount is too small to trade. Try a larger amount." });
  });
  it("leaves money and orders intact after a refusal or an overspend", () => {
    const state = funded();
    for (const cmd of [{ ...buy, outcome: "refuse" }, { ...buy, amount: "61" }] as DemoCommand[]) {
      expect(runDemo(state, cmd).ok).toBe(false);
      expect(state.ready.USDT).toBe(6000n);
      expect(state.waiting).toEqual([]);
    }
  });
  it("locks the correct coin for each waiting trade and releases only the cancelled order", () => {
    let state = apply(funded(), buy);
    state = apply(state, { ...buy, amount: "6", outcome: "wait" });
    state = apply(state, { action: "sell", coin: "PDEX", amount: "1.5", outcome: "wait" });
    expect(state.ready).toEqual({ PDEX: 850n, USDT: 3400n });
    const [first, second] = state.waiting;
    const cancelled = apply(state, { action: "cancel", id: first.id });
    expect(cancelled.ready).toEqual({ PDEX: 850n, USDT: 4000n });
    expect(cancelled.waiting).toEqual([second]);
    expect(runDemo(cancelled, { action: "cancel", id: first.id }).ok).toBe(false);
    const completed = apply(cancelled, { action: "cancel", id: second.id });
    expect(completed.ready.PDEX).toBe(1000n);
  });
  it("recovers a lost reply after reload without accepting or applying a second write", () => {
    const lost: DemoCommand = { ...buy, outcome: "lost" };
    const saved = JSON.stringify([add, lost]);
    const state = readDemo(saved)?.state;
    expect(state?.pending).toBe(true);
    expect(runDemo(state!, buy).ok).toBe(false);
    const checked = apply(state!, { action: "check" });
    expect(checked.pending).toBe(false);
    expect(checked.ready).toEqual({ PDEX: 1000n, USDT: 4000n });
    expect(checked.last).toMatch(/10 PDEX/);
    expect(runDemo(checked, { action: "check" }).ok).toBe(false);
  });
  it.each(["{", "{}", "[null]", JSON.stringify([{ ...add, coin: "other" }]),
    JSON.stringify([{ ...buy, coin: "PDEX" }]), JSON.stringify([{ ...add, outcome: "wait" }]),
    JSON.stringify([{ ...add, outcome: "invented" }]), JSON.stringify([add, { action: "cancel", id: 1 }])])(
    "declines corrupt or impossible saved practice history %s", text => {
      expect(readDemo(text)).toBeNull();
    });
});

it("rejects unsupported action, coin and outcome combinations at the venue entry point", () => {
  const state = funded();
  for (const command of [
    { ...add, outcome: "wait" }, { ...buy, coin: "PDEX" }, { ...add, outcome: "part" },
    { action: "sell", coin: "USDT", amount: "1", outcome: "fill" },
  ] as DemoCommand[]) {
    expect(runDemo(state, command).ok).toBe(false);
  }
});
