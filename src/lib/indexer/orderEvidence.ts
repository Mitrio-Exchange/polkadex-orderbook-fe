import type { OutcomeRecord } from "./outcomes";
import type { IndexedOrder } from "./types";

export type OrderEvidence = "matched" | "mismatch" | "missing" | "earlier-window" | "refused";
type RecordOf<K extends OutcomeRecord["outcome"]> = Extract<OutcomeRecord, { outcome: K }>;
export type OrderReceipt = { coin: string; fee: string; gross: string; net: string };
type Totals = { fee: bigint; gross: bigint };
type OrderFacts = {
  totals: Totals | null;
  terms?: RecordOf<"accepted">;
  party?: Pick<IndexedOrder, "account" | "side" | "market">;
  refusal?: RecordOf<"refused">;
  close?: RecordOf<"closed">;
  remaining?: bigint;
  filled: bigint;
  firstFill?: bigint;
  lastFill?: bigint;
  ts: string;
  conflict: boolean;
};

export type ArchivedOrder = Pick<IndexedOrder, "id" | "account" | "tsMs" | "snapshotId" | "price" | "reason"> & {
  receipt: OrderReceipt | null;
  knownFilledLots: string; termsSnapshotId: string | null; market: string | null; side: IndexedOrder["side"] | null;
  type: IndexedOrder["type"] | null; outcome: IndexedOrder["outcome"] | null; lots: string | null; filledLots: string | null;
};
type PriorTerms = { totals: Totals | null; terms: RecordOf<"accepted">; filled: bigint; lastFill?: bigint; lastTime: string };
type OrderSource = { snapshotId: string; blockNumber: string; acceptedTerms: (id: string) => PriorTerms | undefined };

function finalOutcome(facts: OrderFacts): IndexedOrder["outcome"] | null {
  const reason = facts.close?.reason;
  return reason === "Filled" ? "filled" : reason === "Cancelled" ? "cancelled" :
    reason ? "closed" : facts.refusal ? "rejected" : facts.remaining !== undefined ? "resting" : null;
}

function receipt(terms: RecordOf<"accepted">, current: Totals | null, earlier?: Totals | null): OrderReceipt | null {
  if (!current || earlier === null) return null;
  const [base, quote] = terms.market.split("_");
  const gross = current.gross + (earlier?.gross ?? 0n);
  const fee = current.fee + (earlier?.fee ?? 0n);
  return { coin: terms.side === "buy" ? base : quote, fee: String(fee), gross: String(gross), net: String(gross - fee) };
}

// Build one lookup for the whole verified file. A fill can affect two different orders.
export function projectOrders(records: readonly OutcomeRecord[], snapshotId: string, blockNumber: string) {
  const orders = new Map<string, OrderFacts>();
  function entry(id: string, ts: string) {
    const existing = orders.get(id);
    if (existing) {
      existing.ts = ts;
      return existing;
    }
    const facts: OrderFacts = { ts, filled: 0n, totals: { fee: 0n, gross: 0n }, conflict: false };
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
    const seq = BigInt(fill.seq);
    if (facts.lastFill !== undefined && seq < facts.lastFill) facts.conflict = true;
    facts.firstFill ??= seq;
    facts.lastFill = seq;
    const lots = BigInt(fill.lots);
    facts.filled += lots;
    const gross = BigInt(side === "buy" ? fill.base_amount : fill.quote_amount);
    const fee = BigInt(id === fill.maker_order_id ? fill.maker_fee : fill.taker_fee);
    if (!lots || fill.base_amount === "0" || fill.quote_amount === "0" || fee > gross) {
      facts.totals = null;
    } else if (facts.totals) {
      facts.totals.gross += gross;
      facts.totals.fee += fee;
    }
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

  function orderEvidence(row: IndexedOrder): OrderEvidence {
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
    const outcome = finalOutcome(facts);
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
  }

  function orderReceipt(row: IndexedOrder): OrderReceipt | null {
    if (row.revoked || orderEvidence(row) !== "matched") return null;
    const facts = orders.get(row.id);
    return facts?.terms ? receipt(facts.terms, facts.totals) : null;
  }

  function acceptedTerms(id: string) {
    const facts = orders.get(id);
    // An already closed order cannot acquire new effects in a later window.
    if (!facts?.terms || facts.conflict || facts.close || facts.refusal || facts.filled > BigInt(facts.terms.lots)) return;
    return { terms: { ...facts.terms }, totals: facts.totals && { ...facts.totals }, filled: facts.filled, lastFill: facts.lastFill, lastTime: facts.ts };
  }

  function walletOrders(account: string, from: number, through: number, earlier?: OrderSource) {
    const rows: ArchivedOrder[] = [];
    const prior = earlier && BigInt(earlier.snapshotId) < BigInt(snapshotId) &&
      BigInt(earlier.blockNumber) <= BigInt(blockNumber) ? earlier : undefined;
    for (const [id, facts] of orders) {
      const tsMs = Number(facts.ts);
      if (facts.conflict || !Number.isSafeInteger(tsMs) || !Number.isFinite(new Date(tsMs).getTime()) ||
          tsMs < from || tsMs > through) continue;
      const refused = facts.refusal;
      if (refused && (facts.terms || facts.close || facts.party || facts.remaining !== undefined || facts.filled !== 0n)) continue;
      const earlierTerms = !facts.terms && !refused ? prior?.acceptedTerms(id) : undefined;
      if (earlierTerms && (BigInt(earlierTerms.lastTime) > BigInt(facts.ts) || (earlierTerms.lastFill !== undefined &&
          facts.firstFill !== undefined && earlierTerms.lastFill >= facts.firstFill))) continue;
      const terms = facts.terms ?? earlierTerms?.terms;
      const party = facts.party;
      if (terms && (BigInt(terms.ts_ms) > BigInt(facts.ts) || (party && (party.account !== terms.main ||
          party.market !== terms.market || party.side !== terms.side)))) continue;
      if ((terms?.main ?? party?.account ?? refused?.main) !== account) continue;
      const outcome = finalOutcome(facts);
      const lots = terms ? BigInt(terms.lots) : null;
      let traded: bigint | null = null;
      if (refused || facts.terms) traded = facts.filled;
      else if (lots !== null && outcome === "filled") traded = lots;
      else if (lots !== null && facts.remaining !== undefined) traded = lots - facts.remaining;
      const observed = facts.filled + (earlierTerms?.filled ?? 0n);
      if (lots !== null && observed > lots) continue;
      if (traded !== null && lots !== null) {
        if (traded < observed || traded > lots || (outcome === "filled" && traded !== lots)) continue;
        if (facts.remaining !== undefined && traded + facts.remaining !== lots) continue;
      }
      const termsId = facts.terms ? snapshotId : earlierTerms ? prior?.snapshotId : null;
      const amounts = terms && outcome && traded === observed ? receipt(terms, facts.totals, earlierTerms?.totals) : null;
      rows.push({ id, account, tsMs, snapshotId, receipt: amounts, knownFilledLots: observed.toString(), termsSnapshotId: termsId ?? null,
        market: terms?.market ?? party?.market ?? null, side: terms?.side ?? party?.side ?? null,
        type: terms ? terms.order_type === "market" ? "market" : "limit" : null, price: terms?.price ?? null,
        lots: terms?.lots ?? null, filledLots: traded?.toString() ?? null, outcome, reason: facts.close?.reason ?? refused?.reason ?? null });
    }
    return rows.sort((a, b) => b.tsMs - a.tsMs || b.id.length - a.id.length || b.id.localeCompare(a.id));
  }
  return { snapshotId, blockNumber, acceptedTerms, orderEvidence, orderReceipt, walletOrders };
}
