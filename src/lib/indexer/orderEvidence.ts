import type { OutcomeRecord } from "./outcomes";
import type { IndexedOrder } from "./types";

export type OrderEvidence = "matched" | "mismatch" | "missing" | "earlier-window" | "refused";
type RecordOf<K extends OutcomeRecord["outcome"]> = Extract<OutcomeRecord, { outcome: K }>;
type OrderFacts = {
  terms?: RecordOf<"accepted">;
  party?: Pick<IndexedOrder, "account" | "side" | "market">;
  refusal?: RecordOf<"refused">;
  close?: RecordOf<"closed">;
  remaining?: bigint;
  filled: bigint;
  ts: string;
  conflict: boolean;
};

// Build one lookup for the whole verified file. A fill can affect two different orders.
export function projectOrders(records: readonly OutcomeRecord[], snapshotId: string) {
  const orders = new Map<string, OrderFacts>();
  function entry(id: string, ts: string) {
    const existing = orders.get(id);
    if (existing) {
      existing.ts = ts;
      return existing;
    }
    const facts: OrderFacts = { ts, filled: 0n, conflict: false };
    orders.set(id, facts);
    return facts;
  }

  function addFill(id: string, owner: string, side: IndexedOrder["side"], fill: RecordOf<"filled">) {
    const facts = entry(id, fill.ts_ms);
    const party = facts.party ??= { account: owner, side, market: fill.market };
    if (party.account !== owner || party.side !== side || party.market !== fill.market ||
        (facts.close && facts.close.seq !== fill.seq) || fill.maker_order_id === fill.taker_order_id) {
      facts.conflict = true;
    }
    const lots = BigInt(fill.lots);
    facts.filled += lots;
    if (facts.remaining !== undefined) {
      facts.remaining -= lots;
      if (facts.remaining < 0n) facts.conflict = true;
    }
  }

  for (const record of records) {
    switch (record.outcome) {
      case "accepted": {
        const alreadySeen = orders.has(record.seq);
        const facts = entry(record.seq, record.ts_ms);
        facts.conflict ||= alreadySeen;
        facts.terms = { ...record };
        facts.party = { account: record.main, side: record.side, market: record.market };
        break;
      }
      case "resting": {
        const facts = entry(record.order_id, record.ts_ms);
        const remaining = BigInt(record.remaining_lots);
        if (facts.close || (facts.remaining !== undefined && facts.remaining !== remaining) ||
            (facts.terms && remaining + facts.filled !== BigInt(facts.terms.lots))) facts.conflict = true;
        facts.remaining = remaining;
        break;
      }
      case "closed": {
        const facts = entry(record.order_id, record.ts_ms);
        if (facts.close) facts.conflict = true;
        facts.close = { ...record };
        break;
      }
      case "filled":
        addFill(record.maker_order_id, record.maker, record.maker_side, record);
        addFill(record.taker_order_id, record.taker, record.maker_side === "buy" ? "sell" : "buy", record);
        break;
      case "refused":
        if (record.request === "order") {
          const alreadySeen = orders.has(record.seq);
          const facts = entry(record.seq, record.ts_ms);
          facts.conflict ||= alreadySeen;
          facts.refusal = { ...record };
        }
        break;
    }
  }

  return (row: IndexedOrder): OrderEvidence => {
    if (row.snapshotId !== snapshotId) return "mismatch";
    const facts = orders.get(row.id);
    if (!facts) return "missing";
    if (facts.conflict || String(row.tsMs) !== facts.ts) return "mismatch";
    const party = facts.party;
    if (party && (row.account !== party.account || row.side !== party.side || row.market !== party.market)) return "mismatch";
    if (facts.refusal) {
      const refused = facts.refusal;
      return !facts.close && facts.remaining === undefined && facts.filled === 0n && row.outcome === "rejected" &&
        row.account === refused.main && row.reason === refused.reason &&
        row.filledLots === "0" ? "refused" : "mismatch";
    }
    const reason = facts.close?.reason;
    const outcome = reason === "Filled" ? "filled" : reason === "Cancelled" ? "cancelled" :
      reason ? "closed" : facts.remaining !== undefined ? "resting" : null;
    const reasonMatches = row.reason === (reason ?? null) ||
      (row.reason === null && (outcome === "filled" || outcome === "cancelled"));
    if (outcome && (row.outcome !== outcome || !reasonMatches)) return "mismatch";
    const terms = facts.terms;
    if (!terms) {
      // The index parser has validated these as exact u128s. A partial file can still contradict them.
      const traded = BigInt(row.filledLots);
      if (traded < facts.filled || (outcome === "filled" && row.filledLots !== row.lots) ||
          (facts.remaining !== undefined && traded + facts.remaining !== BigInt(row.lots))) return "mismatch";
      return "earlier-window";
    }
    const lots = BigInt(terms.lots);
    const sizeMatches = facts.filled <= lots && (outcome !== "filled" || facts.filled === lots);
    const matches = row.type === (terms.order_type === "market" ? "market" : "limit") && row.price === (terms.price ?? null) &&
      row.lots === terms.lots && row.filledLots === facts.filled.toString() && outcome !== null && sizeMatches;
    return matches ? "matched" : "mismatch";
  };
}
