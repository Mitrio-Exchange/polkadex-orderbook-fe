import type { OutcomeRecord } from "./outcomes";
import type { IndexedOrder } from "./types";

export type OrderEvidence = "matched" | "mismatch" | "missing" | "earlier-window" | "refused";
type RecordOf<K extends OutcomeRecord["outcome"]> = Extract<OutcomeRecord, { outcome: K }>;
type OrderFacts = {
  terms?: RecordOf<"accepted">;
  refusal?: RecordOf<"refused">;
  close?: RecordOf<"closed">;
  resting: boolean;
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
    const facts: OrderFacts = { ts, resting: false, filled: 0n, conflict: false };
    orders.set(id, facts);
    return facts;
  }

  function addFill(id: string, owner: string, side: IndexedOrder["side"], fill: RecordOf<"filled">) {
    const facts = entry(id, fill.ts_ms);
    const terms = facts.terms;
    if ((terms && (terms.main !== owner || terms.side !== side || terms.market !== fill.market)) ||
        (facts.close && facts.close.seq !== fill.seq) || fill.maker_order_id === fill.taker_order_id) {
      facts.conflict = true;
    }
    facts.filled += BigInt(fill.lots);
  }

  for (const record of records) {
    switch (record.outcome) {
      case "accepted": {
        const alreadySeen = orders.has(record.seq);
        const facts = entry(record.seq, record.ts_ms);
        facts.conflict ||= alreadySeen;
        facts.terms = { ...record };
        break;
      }
      case "resting": {
        const facts = entry(record.order_id, record.ts_ms);
        facts.resting = true;
        if (facts.close || (facts.terms && BigInt(record.remaining_lots) + facts.filled !== BigInt(facts.terms.lots))) {
          facts.conflict = true;
        }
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
    if (facts.conflict) return "mismatch";
    if (facts.refusal) {
      const refused = facts.refusal;
      return !facts.close && !facts.resting && facts.filled === 0n && row.outcome === "rejected" &&
        row.account === refused.main && row.reason === refused.reason && String(row.tsMs) === refused.ts_ms &&
        row.filledLots === "0" ? "refused" : "mismatch";
    }
    const terms = facts.terms;
    if (!terms) return "earlier-window";
    const reason = facts.close?.reason;
    const outcome = reason === "Filled" ? "filled" : reason === "Cancelled" ? "cancelled" :
      reason ? "closed" : facts.resting ? "resting" : null;
    const reasonMatches = row.reason === (reason ?? null) ||
      (row.reason === null && (outcome === "filled" || outcome === "cancelled"));
    const lots = BigInt(terms.lots);
    const sizeMatches = facts.filled <= lots && (outcome !== "filled" || facts.filled === lots);
    const matches = row.account === terms.main && row.market === terms.market && row.side === terms.side &&
      row.type === (terms.order_type === "market" ? "market" : "limit") && row.price === (terms.price ?? null) &&
      row.lots === terms.lots && row.filledLots === facts.filled.toString() && String(row.tsMs) === facts.ts &&
      row.outcome === outcome && reasonMatches && sizeMatches;
    return matches ? "matched" : "mismatch";
  };
}
