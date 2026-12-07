// An isolated market priced at two quote coins per base coin. Both use cents.
import { CHAIN } from "@/config/brand";
import { DEMO as T } from "@/copy/demo";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

export const COINS = [CHAIN.nativeSymbol, "USDT"] as const;
export type DemoCoin = typeof COINS[number];
export type Action = "add" | "send" | "buy" | "sell";
export type Outcome = "fill" | "part" | "wait" | "refuse" | "lost";
export type Request = { action: Action; coin: DemoCoin; amount: string; outcome: Outcome };
export type DemoCommand = Request | { action: "check" } | { action: "cancel"; id: number };
type Funds = Record<DemoCoin, bigint>;
type Waiting = { id: number; coin: DemoCoin; held: bigint };
export type DemoState = {
  wallet: Funds; ready: Funds; waiting: Waiting[]; nextId: number;
  last: string; pending: boolean;
};
const [base, quote] = COINS;
export const PRACTICE_PRICE = 2n;
export const initialDemo = (): DemoState => ({
  wallet: { [base]: 2000n, [quote]: 10000n }, ready: { [base]: 0n, [quote]: 0n },
  waiting: [], nextId: 1, last: "", pending: false,
});
export const display = (units: bigint) => unitsText(units, 2);
export const quantity = (units: bigint, coin: DemoCoin) => `${display(units)} ${coin}`;
export const isTrade = (action: Action) => action === "buy" || action === "sell";
const fail = (error: string) => ({ ok: false as const, error });
const done = (state: DemoState) => ({ ok: true as const, state });

function tradeAmounts(action: Action, lots: bigint) {
  return {
    spent: action === "buy" ? lots * PRACTICE_PRICE : lots,
    received: action === "sell" ? lots * PRACTICE_PRICE : lots,
  };
}

export function quoteDemo(state: DemoState, req: Request) {
  if (!isDemoCommand(req)) return fail(T.invalidRequest);
  if (state.pending) return fail(T.lost);
  const amount = req.amount.length <= 80 ? textUnits(req.amount, 2) : null;
  if (amount === null || amount <= 0n) return fail(T.invalid);
  const from = req.coin;
  const source = req.action === "add" ? state.wallet : state.ready;
  if (source[from] < amount) return fail(req.action === "add" ? T.lowWallet : T.lowExchange);
  const to = req.action === "buy" ? base : req.action === "sell" ? quote : from;
  const lots = req.action === "buy" ? amount / PRACTICE_PRICE : amount;
  if (lots === 0n) return fail(T.tooSmall);
  return { ok: true as const, from, to, lots, ...tradeAmounts(req.action, lots) };
}

export function runDemo(state: DemoState, command: DemoCommand) {
  if (command.action === "check") return state.pending ? done({ ...state, pending: false }) : fail(T.stale);
  if (state.pending) return fail(T.lost);
  if (command.action === "cancel") {
    const order = state.waiting.find(entry => entry.id === command.id);
    if (!order) return fail(T.stale);
    return done({ ...state, waiting: state.waiting.filter(entry => entry.id !== order.id),
      ready: { ...state.ready, [order.coin]: state.ready[order.coin] + order.held },
      last: T.released(quantity(order.held, order.coin)) });
  }
  const q = quoteDemo(state, command);
  if (!q.ok) return q;
  if (command.outcome === "refuse") return fail(isTrade(command.action) ? T.tradeRefused : T.walletRefused);
  const next = { ...state, wallet: { ...state.wallet }, ready: { ...state.ready }, pending: command.outcome === "lost" };
  if (command.outcome === "wait") {
    next.ready[q.from] -= q.spent;
    next.waiting = [...state.waiting, { id: next.nextId++, coin: q.from, held: q.spent }];
    next.last = T.waiting(quantity(q.spent, q.from));
  } else if (isTrade(command.action)) {
    const partial = command.outcome === "part";
    const filled = partial ? q.lots / 2n : q.lots;
    if (!filled) return fail(T.noMatch);
    const { spent, received: got } = tradeAmounts(command.action, filled);
    next.ready[q.from] -= spent;
    next.ready[q.to] += got;
    next.last = (partial ? T.partial : T.filled)(quantity(got, q.to), quantity(spent, q.from));
  } else {
    const adding = command.action === "add";
    const delta = adding ? q.spent : -q.spent;
    next.wallet[q.from] -= delta;
    next.ready[q.from] += delta;
    next.last = (adding ? T.added : T.sent)(quantity(q.spent, q.from));
  }
  return done(next);
}

export const outcomesFor = (action: Action): Outcome[] => isTrade(action)
  ? ["fill", "refuse", "part", "wait", "lost"] : ["fill", "refuse", "lost"];

function isDemoCommand(value: unknown): value is DemoCommand {
  if (!value || typeof value !== "object") return false;
  const cmd = value as Record<string, unknown>;
  const action = cmd.action;
  if (action === "check") return true;
  if (action === "cancel") return Number.isSafeInteger(cmd.id);
  if (action !== "add" && action !== "send" && action !== "buy" && action !== "sell") return false;
  return (cmd.coin === base || cmd.coin === quote) && typeof cmd.amount === "string" &&
    (action !== "buy" || cmd.coin === quote) && (action !== "sell" || cmd.coin === base) &&
    outcomesFor(action).some(outcome => outcome === cmd.outcome);
}

// The tab stores only practice commands. Rebuild balances through the same
// checks as a new request; never trust a saved balance or repeat a live call.
export function readDemo(raw: string | null) {
  let state = initialDemo();
  const events: DemoCommand[] = [];
  if (raw === null) return { state, events };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    for (const event of parsed) {
      if (!isDemoCommand(event)) return null;
      const next = runDemo(state, event);
      if (!next.ok) return null;
      state = next.state;
      events.push(event);
    }
    return { state, events };
  } catch { return null; }
}
