import { readDepositProgress } from "./depositProgress";
import { transferDeadline } from "./transferDeadline";
import { consistentWithdrawalReply, withdrawalRequests, withdrawalRefused, withdrawalWhy } from "@/lib/wallet/withdrawalRequests";
import { createDepositRecovery, withDepositLock } from "@/lib/wallet/depositRecovery";
import { readDepositAnchor, readDepositReceipt } from "./depositRecovery";
import { createDepositNodeReader } from "./depositNode";
// The venue behind the trading screens (src/venue): its markets once, a session per trading key and a
// nonce per account. The hooks and providers call this; nothing else in the app calls the gateway.
import type { KeyringPair } from "@polkadot/keyring/types";
import type { Signer } from "@polkadot/types/types";
import { hexToU8a, u8aToHex } from "@polkadot/util";

import { notifyStreamReconnected } from "@orderbook/core/helpers/streamHealth";
import { signRawOrThrow } from "@orderbook/core/helpers/rawSigningPayload";
import { selectSessionRpc } from "./sessionRpc";
import { venueConfig } from "@/config/venue";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { attemptUnlock } from "@/lib/account/lockState";
import {
  otherAccountMessage,
  signingRoute,
  tradingKeyMessage,
  unlockToReadMessage,
  unlockToSignMessage,
} from "@/lib/account/signingGate";
import { toastTitle } from "@/lib/notify/toastTitle";
import { FUNDS } from "@/copy/funds";
import { sameAccount, ss58, toBinding } from "@/venue/codec";
import type { VenueConfig } from "@/venue/config";
import { VenueError, definiteOrderFailure, rejection } from "@/venue/errors";
import { consistentRejection, makeOrderJournal, matchOrderAttempt, orderReplyKnown, withBrowserOrderLock, type OrderLock } from "@/venue/orderJournal";
import { makeCancelJournal, cancelObservation, leftTheBook, withBrowserCancelLock, type CancelAttempt, type CancelCheck, type CancelObservation } from "@/venue/cancelJournal";
import { CANCEL_RECOVERY } from "@/copy/cancelRecovery";
import { ORDER_RECOVERY } from "@/copy/orderRecovery";
import { MARKET_SWITCH } from "@/copy/marketSwitch";
import { HOME } from "@/copy/home";
import { COLLECT } from "@/copy/collect";
import { SEND_TO_WALLET } from "@/copy/sendToWallet";
import { SIMPLE_TRADE } from "@/copy/simpleTrade";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { cancelCameTooLate, confirmedCancelRefusal } from "@/lib/orders/cancellable";
import { TERMINAL } from "@/copy/terminal";
import { STOP_TRADE } from "@/copy/stopTrade";
import { confirmedStop, STOP_TRADE_TIMEOUT_MS } from "@/lib/trade/stopTrade";
import { nonceKeepers, withNonce, type NonceKeepers } from "@/venue/nonce";
import { createVenueRest } from "@/venue/rest";
import { checkedChallenge, openSession, sessionKeeper, type Session, type SessionStore } from "@/venue/session";
import { keyFromPair, signBulkCancel, signCancel, signOrder, signWithdraw, type VenueKey } from "@/venue/signer";
import { browserTransport, openStream, readOnce, streamUrl, type StreamOptions, type Transport } from "@/venue/stream";
import {
  parseSession,
  type AccountOrders,
  type Balance as WireBalance,
  type StreamName,
  type Trade as WireTrade,
  type WriteReply,
} from "@/venue/wire";

import type { Asset, Balance, Market, Order, OrderSide, OrderType, PublicTrade, Ticker, Trade, Transaction } from "../types";
import { chainConnection, chainReader, type ChainCalls, type ChainReader, type Extrinsic } from "./chain";
import { createDeviceRegistration } from "./deviceRegistration";
import { readDeviceAccess, readDeviceLink } from "./deviceAccess";
import { createDeviceRemoval } from "@/lib/account/deviceRemoval";
import { createRemovalNodeReader } from "./removalNode";
import { readOrderReadiness, assertOrderEntry, assertSendsOpen } from "./orderReadiness";
import { orderReadinessFresh } from "@/lib/trade/orderReadiness";
import { readResultBalances } from "./resultBalances";
import { readRecentPrices } from "./recentPrices";
import { RECENT_PRICES } from "@/copy/recentPrices";
import { readWaitingTrades } from "./waitingTrades";
import { WAITING_TRADES_PAGE_LIMIT, WaitingTradesError } from "@/lib/trade/waitingTrades";
import { ResultBalanceError } from "@/lib/trade/resultBalances";
import { sendRemoval } from "./removalSubmission";
import { quoteRemovalFee } from "./removalFee";
import { assertRemovalFeeReview } from "@/lib/account/removalFee";
import { toDeposit, toPendingWithdrawal, toWithdrawal, isWaiting, laneStatus } from "./funds";
import { exitStatusOf, exitUnavailable } from "./exitStatus";
import { exitGate } from "@/venue/exitGate";
import {
  currentOrder,
  fillSummary,
  lotsByOrder,
  toBalance,
  toLevels,
  toMarket,
  toOpenOrder,
  toPastOrder,
  toPublicTrade,
  toTicker,
  toUserTrade,
  venueMarketId,
  type FillSummary,
  type Terms,
} from "./mapping";
import { floorUnits, lotsText, numberText, perLotPrice, priceText, textUnits } from "./units";

// api.md §12: a book message carries the best 20 levels a side, so a read asks for as many.
export const BOOK_DEPTH = 20;
// api.md §9: `limit` bounds both halves of GET /orders, and the gateway caps it at max_orders_page.
const PAGE = 100;

// Who trades: the account, its trading key's address, and that key when this browser holds it,
// looked up when it is needed so an unlock in between is seen.
export type Trader = { mainAddress: string; tradeAddress: string; pair: () => KeyringPair | undefined };
export type Catalogue = {
  markets: Market[];
  assets: Asset[];
  lookup: Map<string, { market: Market; terms: Terms }>;
};
export type OrderArgs = {
  market: Market;
  side: OrderSide;
  type: OrderType;
  price: string;
  /** Base quantity: exact text where the caller has it (no float round trip), or a number. */
  amount: number | string;
  /** A limit order's time in force (api.md section 5.1); good until cancelled when absent. */
  tif?: "gtc" | "ioc" | "fok";
  /** A limit order that may only rest, never take. */
  postOnly?: boolean;
  /** When the order leaves the book, Unix milliseconds (api.md section 5.1 expires_at_ms); never when absent. */
  expiresAtMs?: number | null;
  /** Advanced approval rechecked after nonce lookup and after signing, before durable send. */
  approvalValid?: (market: Market) => boolean;
};
export type Book = { bids: string[][]; asks: string[][] };
// The account's resting orders and its newest orders of every outcome, newest first (api.md §9).
export type AccountOrdersView = { seq: number; open: Order[]; history: Order[] };

export const amountStepMessage = ORDER_OPTIONS.check.amountStep;
export const priceStepMessage = ORDER_OPTIONS.check.priceStep;

// The funding wallet as the signer of a main account's venue request: a wallet's raw signature wraps
// the bytes in <Bytes></Bytes>, the form the gateway takes for a main account (pallet spec ruling 66).
export const walletKey = (address: string, signer: Signer | undefined): VenueKey => ({
  address,
  sign: async (message) => hexToU8a((await signRawOrThrow(signer, address, u8aToHex(message))).signature),
});

const refuse = (message: string): never => {
  throw new VenueError({ kind: "invalid", message });
};

// Only form corrections are suitable for display by the Advanced order form.
const refuseOrderInput = (message: string): never => {
  throw new VenueError({ kind: "invalid", reason: "order_form_input", message });
};

// api.md §5.1: a quantity of whole lots in base units, and a price per lot of whole ticks, checked
// before anything is signed so a nonce is not spent on an order the core would reject.
export const orderFields = (o: OrderArgs, terms: Terms) => {
  const text = typeof o.amount === "string" ? o.amount.trim() : numberText(o.amount);
  const qty = text === null ? null : textUnits(text, terms.baseDecimals);
  if (qty === 0n) refuseOrderInput(SIMPLE_TRADE.why.zeroAmount);
  if (qty === null || qty % terms.lot !== 0n) {
    return refuseOrderInput(amountStepMessage(lotsText(1n, terms), o.market.baseAsset.ticker));
  }
  const side = o.side === "Bid" ? ("buy" as const) : ("sell" as const);
  // An expiry already past is the core's AlreadyExpired: refused here, before a nonce is spent.
  const expires_at_ms = o.expiresAtMs ?? null;
  if (expires_at_ms !== null && (!Number.isSafeInteger(expires_at_ms) || expires_at_ms <= Date.now())) {
    refuseOrderInput(ORDER_OPTIONS.check.expiryPassed);
  }
  // Only an order given an expiry gains the field: a default order's fields stay the reviewed ones,
  // and signOrder sends expires_at_ms null for it as before.
  const expiry = expires_at_ms === null ? {} : { expires_at_ms };
  if (o.type === "MARKET") return { market: terms.venueId, side, order_type: { type: "market" as const, qty }, ...expiry };
  const price = perLotPrice(o.price, terms);
  if (price === 0n) refuseOrderInput(SIMPLE_TRADE.why.zeroPrice);
  if (price === null || price % terms.tick !== 0n) {
    return refuseOrderInput(priceStepMessage(priceText(terms.tick, terms), o.market.quoteAsset.ticker));
  }
  if (o.postOnly && o.tif && o.tif !== "gtc") refuseOrderInput(ORDER_OPTIONS.check.postOnlyRests);
  const order_type = { type: "limit" as const, price, qty, tif: o.tif ?? ("gtc" as const), post_only: o.postOnly ?? false };
  return { market: terms.venueId, side, order_type, ...expiry };
};

export const createVenueService = (deps: {
  config: VenueConfig;
  fetch?: typeof fetch;
  chain?: ChainReader;
  calls?: ChainCalls;
  transport?: Transport;
  orderStorage?: Storage;
  freshSession?: boolean;
  orderLock?: OrderLock;
}) => {
  const { config } = deps;
  const rest = createVenueRest({ baseUrl: config.gatewayUrl, fetch: deps.fetch });
  const binding = toBinding(config.genesisHash, config.venueId);
  const onChain = chainReader(config.rpcUrl, config);
  const chain = deps.chain ?? onChain.reader;
  const calls = deps.calls ?? onChain.calls;
  const transport = deps.transport ?? browserTransport;
  const orderLock = deps.orderLock ?? withBrowserOrderLock;
  const cancelLock = deps.orderLock ?? withBrowserCancelLock;
  const cancelJournal = (t: Trader) => makeCancelJournal({
    genesisHash: config.genesisHash, venueId: config.venueId, main: t.mainAddress, storage: deps.orderStorage,
  });
  const orderJournal = (t: Trader) => makeOrderJournal({
    genesisHash: config.genesisHash, venueId: config.venueId, main: t.mainAddress, storage: deps.orderStorage,
  });
  const native: Asset = { id: config.nativeAssetId, ticker: config.nativeSymbol, name: config.nativeSymbol, decimal: config.nativeDecimals };

  const readAsset = async (id: string): Promise<Asset | null> => {
    if (id === native.id) return native;
    const meta = await chain.assetMeta(BigInt(id.slice("local:".length)));
    return meta && { id, ticker: meta.symbol, name: meta.name, decimal: meta.decimals };
  };

  // api.md §8: the markets, and the assets the settlement pallet's registry takes, each with its
  // symbol and decimals from the chain's asset metadata, the native token's from settings.
  const load = async (signal: AbortSignal): Promise<Catalogue> => {
    const [listed, allowed] = await Promise.all([rest.markets(signal).then((m) => m.markets), chain.allowlist()]);
    signal.throwIfAborted();
    const ids = [...new Set([...allowed.map((a) => a.asset), ...listed.flatMap((m) => [m.base, m.quote])])];
    const found = await Promise.all(
      ids.map(async (id): Promise<Asset | null> => {
        const asset = await readAsset(id);
        signal.throwIfAborted();
        if (!asset) console.warn(`[venue] ${id} has no metadata on chain, so it and its markets are left out`);
        return asset;
      })
    );
    const assets = new Map(found.flatMap((asset) => (asset ? [[asset.id, asset] as const] : [])));
    const lookup = new Map<string, { market: Market; terms: Terms }>();
    const markets: Market[] = [];
    for (const w of listed) {
      const base = assets.get(w.base);
      const quote = assets.get(w.quote);
      // One unknown asset costs its markets, never the list.
      if (!base || !quote) continue;
      const entry = toMarket(w, base, quote);
      lookup.set(entry.market.id, entry).set(w.id, entry);
      // A disabled market takes no orders, so it is not offered; orders in it still resolve.
      if (w.enabled) markets.push(entry.market);
    }
    return { markets, assets: [...assets.values()], lookup };
  };

  // Bound the whole read even if a gateway or chain reader ignores abort.
  // Cancelling one grouped view must never cancel the shared catalogue.
  const publicRead = async <T>(
    read: (signal: AbortSignal) => Promise<T>,
    timeout: () => VenueError,
    signal?: AbortSignal,
  ): Promise<T> => {
    signal?.throwIfAborted();
    const stop = new AbortController();
    const leave = () => stop.abort(signal?.reason);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(timeout()), 15_000);
    });
    signal?.addEventListener("abort", leave, { once: true });
    try {
      return await Promise.race([read(stop.signal), cancelled]);
    } catch (error) {
      stop.abort(error);
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", leave);
    }
  };
  const readCatalogue = () => publicRead(load, () => new VenueError({
    kind: "network", endpoint: "GET /v1/markets", message: MARKET_SWITCH.failed,
  }));

  let catalogue: Promise<Catalogue> | null = null;
  let loaded: Catalogue | null = null;
  // Loaded once and shared; a failed load is asked again by the next caller.
  const markets = (): Promise<Catalogue> =>
    (catalogue ??= readCatalogue().then(
      (c) => (loaded = c),
      (error) => {
        catalogue = null;
        throw error;
      }
    ));
  const entryOf = async (id: string) => (await markets()).lookup.get(id) ?? refuse(`${id} is not a market of this venue`);

  const unknown = new Set<string>();
  const resolve = <T>(c: Catalogue, market: string, make: (hit: { market: Market; terms: Terms }) => T): T[] => {
    const hit = c.lookup.get(market);
    if (!hit && !unknown.has(market)) console.warn(`[venue] ${market} is not a known market, so its rows are left out`);
    if (!hit) unknown.add(market);
    return hit ? [make(hit)] : [];
  };
  const balancesOf = (c: Catalogue, main: string, snapshot: { main: string; balances: WireBalance[] }): Balance[] => {
    const { balances } = snapshot;
    if (!sameAccount(snapshot.main, main) || new Set(balances.map(row => row.asset)).size !== balances.length) {
      throw new VenueError({ kind: "unavailable", message: FUNDS.failedBalances });
    }
    const assets = new Map(c.assets.map((asset) => [asset.id, asset]));
    return balances.flatMap((b) => {
      const asset = assets.get(b.asset);
      return asset ? [toBalance(b, asset)] : [];
    });
  };

  // Every venue request and every session is signed by the trading key this browser holds; the
  // extension signs extrinsics only. A key saved without a password opens with "" (lib/account/lockState).
  const keyOf = (t: Trader, locked: string): VenueKey => {
    if (signingRoute(t) !== "local") refuse(tradingKeyMessage());
    const pair = t.pair() ?? refuse(keyElsewhereMessage());
    if (pair.isLocked && !attemptUnlock(pair, "").ok) throw new VenueError({ kind: "locked", message: locked });
    return keyFromPair(pair);
  };

  // A granted session is kept per tab in sessionStorage, never localStorage, until it expires or
  // its key is removed, so a reload reads the account without unlocking the key again. The token
  // authorises reads of this one account only (api.md §4).
  const sessionKey = (id: string) => `venue-session:${config.genesisHash}:${config.venueId}:${id}`;
  const tab = (): Storage | null => {
    try {
      return globalThis.sessionStorage ?? null;
    } catch {
      // A tab that refuses storage keeps the session in memory, as before.
      return null;
    }
  };
  const unstore = (id: string): void => {
    try {
      tab()?.removeItem(sessionKey(id));
    } catch {
      // Nothing was stored where nothing can be.
    }
  };
  const storeOf = (id: string, held: { trader: Trader }): SessionStore => ({
    load: () => {
      let kept: Session | null = null;
      try {
        const text = tab()?.getItem(sessionKey(id));
        kept = text ? parseSession(JSON.parse(text), "the stored session") : null;
      } catch (error) {
        console.warn(`[venue] a stored session could not be read, so a new one is opened: ${toastTitle(error)}`);
      }
      // Only the account this key was granted for: another account's session is not this one's.
      return kept && sameAccount(kept.proxy, id) && sameAccount(kept.main, held.trader.mainAddress) ? kept : null;
    },
    save: (session) => {
      try {
        tab()?.setItem(sessionKey(id), JSON.stringify(session));
      } catch (error) {
        console.warn(`[venue] the session is kept for this page only: ${toastTitle(error)}`);
      }
    },
    clear: () => unstore(id),
  });

  type Held<K> = { trader: Trader; keeper: K };
  const sessions = new Map<string, Held<ReturnType<typeof sessionKeeper>>>();
  // api.md §4: one session per trading key, opened with its key and checked against the account.
  const sessionOf = (t: Trader) => {
    if (signingRoute(t) !== "local") refuse(tradingKeyMessage());
    const id = ss58(t.tradeAddress);
    let held = sessions.get(id);
    if (!held) {
      const entry = { trader: t } as Held<ReturnType<typeof sessionKeeper>>;
      const open = async () => {
        const grant = await openSession(rest, binding, keyOf(entry.trader, unlockToReadMessage()));
        // api.md §4: main is the chain's record of the key, never what the app assumed.
        if (!sameAccount(grant.main, entry.trader.mainAddress)) refuse(otherAccountMessage());
        return grant;
      };
      entry.keeper = sessionKeeper(open, deps.freshSession ? {} : { store: storeOf(id, entry) });
      sessions.set(id, (held = entry));
    }
    held.trader = t;
    return held.keeper;
  };
  // A key removed from the chain or from this browser takes its session with it.
  const forget = (tradeAddress: string): void => {
    const id = ss58(tradeAddress);
    sessions.delete(id);
    unstore(id);
  };
  const read = async <T>(t: Trader, use: (token: string) => Promise<T>): Promise<T> => sessionOf(t).read(use);

  const nonces = new Map<string, Held<NonceKeepers>>();
  // api.md §6, ruling 73: two counters per account, trading and withdrawal, both counted from what
  // GET /orders reports, so a trading key can never block a withdrawal.
  const noncesOf = (t: Trader): NonceKeepers => {
    const id = ss58(t.mainAddress);
    let held = nonces.get(id);
    if (!held) {
      const entry = { trader: t } as Held<NonceKeepers>;
      entry.keeper = nonceKeepers(() => read(entry.trader, (token) => rest.orders(token, { limit: 1 })));
      nonces.set(id, (held = entry));
    }
    held.trader = t;
    return held.keeper;
  };

  // api.md §9: the resting orders page by offset; the history half is the account's newest orders.
  const ordersOf = async (t: Trader): Promise<AccountOrders> => {
    const first = await read(t, (token) => rest.orders(token, { limit: PAGE }));
    noncesOf(t).observe(first);
    const orders = [...first.orders];
    while (orders.length < first.total_orders) {
      const next = await read(t, (token) => rest.orders(token, { limit: PAGE, offset: orders.length }));
      if (!next.orders.length) break;
      orders.push(...next.orders);
    }
    return { ...first, orders };
  };
  // api.md §9: the account's recent fills, oldest first, the gateway's max_trades at most.
  const fillsOf = async (t: Trader): Promise<WireTrade[]> =>
    (await read(t, (token) => rest.accountTrades(token, { limit: PAGE }))).trades;
  // Each order as it stands now: the history row corrected by the resting orders and the fills.
  const viewOf = (c: Catalogue, page: AccountOrders, fills: WireTrade[], t: Trader): AccountOrdersView => {
    const past = new Map(page.history.map((h) => [h.order_id, h]));
    const resting = new Map(page.orders.map((o) => [o.order_id, o]));
    const traded = lotsByOrder(fills);
    const open = page.orders.flatMap((o) =>
      resolve(c, o.market, (hit) => toOpenOrder(o, past.get(o.order_id), hit.terms, hit.market, t.tradeAddress))
    );
    const history = page.history.flatMap((h) =>
      resolve(c, h.market, (hit) => {
        const now = currentOrder(h, resting.get(h.order_id), traded.get(h.order_id), hit.terms);
        return toPastOrder(now, hit.terms, hit.market, t.tradeAddress);
      })
    );
    return { seq: page.seq, open, history: history.reverse() };
  };

  const url = (name: StreamName, marketId?: string) =>
    streamUrl(config.wsUrl, name, marketId === undefined ? undefined : venueMarketId(marketId));
  const assetOf = (c: Catalogue, id: string): Asset | undefined => {
    const asset = c.assets.find((a) => a.id === id);
    if (!asset && !unknown.has(id)) console.warn(`[venue] ${id} is not a known asset, so its rows are left out`);
    if (!asset) unknown.add(id);
    return asset;
  };

  // api.md §12: the account's withdrawals come only on their stream, so a read takes its snapshot;
  // each leaf of an accepted snapshot is then read on chain for its lane. A leaf whose snapshot is
  // not yet accepted is still among the pending requests, so it is listed once, as pending.
  const withdrawalsOf = async (t: Trader): Promise<Transaction[]> => {
    const view = await readOnce({
      name: "withdrawals",
      url: url("withdrawals"),
      transport,
      token: (refused) => sessionOf(t).token(refused),
    });
    if (!sameAccount(view.main, t.mainAddress)) throw new VenueError({ kind: "unavailable", message: HOME.sendsFailed });
    const accepted = view.withdrawals.filter((leaf) => leaf.accepted);
    // An asset can leave the trading catalogue while the account still has a send to collect.
    const ids = new Set([...view.pending, ...accepted].map((row) => row.asset));
    const assets = new Map(await Promise.all([...ids].map(async (id) => {
      const asset = loaded?.assets.find((a) => a.id === id) ?? await readAsset(id);
      if (!asset) throw new VenueError({ kind: "unavailable", message: HOME.sendsFailed });
      return [id, asset] as const;
    })));

    const pending = view.pending.map((p) => toPendingWithdrawal(p.amount, assets.get(p.asset)!));
    const records = await Promise.all(accepted.map((leaf) =>
      chain.claimRecord({ snapshotId: leaf.snapshot_id, index: leaf.index, asset: leaf.asset })));
    const waits = accepted.some((leaf, i) => records[i].slowLaneOpensAt !== null && isWaiting(laneStatus(BigInt(leaf.amount), records[i])));
    const blockTimeMs = waits ? await chain.blockTimeMs?.() ?? null : null;
    const leaves = accepted.map((leaf, i) => toWithdrawal(leaf, assets.get(leaf.asset)!, records[i], blockTimeMs));
    return [...pending, ...leaves.reverse()];
  };

  // api.md §11: the venue keeps no deposit history; the pallet logs an account's deposits since
  // the last snapshot, and /healthz says how far the venue has applied them.
  const depositsOf = async (main: string): Promise<Transaction[]> => {
    const c = await markets();
    const [logged, health] = await Promise.all([chain.depositLog(main, c.assets.map((a) => a.id)), rest.health()]);
    const applied = BigInt(health.last_ingress_nonce);
    const newestFirst = [...logged].sort((a, b) => {
      if (a.ingressNonce === b.ingressNonce) return 0;
      return a.ingressNonce > b.ingressNonce ? -1 : 1;
    });
    return newestFirst.flatMap((d) => {
      const asset = assetOf(c, d.asset);
      return asset ? [toDeposit(d, asset, applied)] : [];
    });
  };

  const settled = (reply: WriteReply, endpoint: string): WriteReply => {
    if (reply.rejected) throw rejection(reply.rejected, endpoint);
    return reply;
  };

  /** How the trade of a stop without a reply stands now. Reads only: it never signs or sends a stop. */
  const readCancel = async (t: Trader, id: string, stop: AbortSignal): Promise<CancelCheck> => {
    const journal = cancelJournal(t);
    const attempt = journal.read().find(a => a.id === id);
    if (attempt?.state !== "pending") throw new VenueError({ kind: "invalid", message: CANCEL_RECOVERY.changed });
    const requirePending = () => {
      const current = journal.read().find(row => row.id === id);
      if (current?.state !== "pending" || current.orderId !== attempt.orderId || current.createdAt !== attempt.createdAt)
        throw new VenueError({ kind: "invalid", message: CANCEL_RECOVERY.changed });
    };
    // A session read may need unlock, but this path never signs or sends a cancel.
    let renewed = false;
    const renew = async () => {
      const key = keyOf(t, unlockToReadMessage());
      const grant = await openSession(rest, binding, {
        address: key.address,
        sign: message => { requirePending(); return key.sign(message); },
      }, stop);
      stop.throwIfAborted();
      if (!sameAccount(grant.main, t.mainAddress)) throw new VenueError({ kind: "malformed", message: CANCEL_RECOVERY.checkFailed });
      requirePending();
      renewed = true; return grant.token;
    };
    let token = sessionOf(t).cachedToken() ?? await renew();
    const read = async (offset: number): Promise<AccountOrders> => {
      try { return await rest.orders(token, { limit: 500, ...(offset ? { offset } : {}) }, stop); }
      catch (error) {
        stop.throwIfAborted();
        if (renewed || !(error instanceof VenueError) || !["bad_token", "missing_token"].includes(error.kind)) throw error;
        token = await renew();
        return rest.orders(token, { limit: 500, ...(offset ? { offset } : {}) }, stop);
      }
    };
    // The exchange may cut a page short. Each page is judged on its own, so orders that come and go
    // between two pages cannot make a waiting trade look gone.
    let state: CancelObservation = "unknown"; let ended = false; let seq = 0;
    for (let offset = 0, pages = 0; pages < WAITING_TRADES_PAGE_LIMIT; pages++) {
      const page = await read(offset);
      stop.throwIfAborted();
      requirePending();
      if (!sameAccount(page.main, t.mainAddress) || page.offset !== offset)
        throw new VenueError({ kind: "malformed", message: CANCEL_RECOVERY.checkFailed });
      seq = page.seq;
      const seen = cancelObservation(attempt.orderId, page);
      if (seen !== "unknown") state = seen;
      ended = state === "filled" || state === "closed" || leftTheBook(attempt.orderId, page);
      offset += page.orders.length;
      if (state !== "unknown" || ended || !page.orders.length || offset >= page.total_orders) break;
    }
    return { state, ended: ended && state !== "waiting", seq, checkedAt: Date.now() };
  };

  const account = (t: Trader) => ({
    cancelAttempts: () => cancelJournal(t).read(),
    acknowledgeCancelAttempt: (id: string) => {
      const journal = cancelJournal(t);
      return cancelLock(journal.key, async () => journal.acknowledge(id));
    },
    checkCancelAttempt: (id: string, signal?: AbortSignal): Promise<CancelCheck> =>
      transferDeadline(stop => readCancel(t, id, stop), 15_000, signal),
    /** Read again under the stop lock, then close the request if that read shows how the trade stands. */
    settleCancelAttempt: (id: string, signal?: AbortSignal): Promise<CancelCheck> => {
      const journal = cancelJournal(t);
      return cancelLock(journal.key, () => transferDeadline(async stop => {
        const found = await readCancel(t, id, stop);
        if (found.state === "waiting") journal.settle(id, "waiting");
        else if (found.ended) journal.settle(id, "ended");
        return found;
      }, 15_000, signal));
    },
    // Local recovery data is available even before a read session is opened.
    orderAttempt: () => orderJournal(t).read(),
    acknowledgeOrderAttempt: (id: string) => {
      const journal = orderJournal(t);
      return orderLock(journal.key, async () => journal.acknowledge(id));
    },
    checkOrderAttempt: (id: string) => {
      const journal = orderJournal(t);
      return orderLock(journal.key, async () => {
        const attempt = journal.read();
        if (!attempt || attempt.body.client_id !== id) throw new VenueError({ kind: "invalid", message: ORDER_RECOVERY.changed });
        if (attempt.state !== "pending") return attempt;
        // This API has bounded history, not an exact receipt endpoint. No POST /orders here.
        const page = await read(t, (token) => rest.orders(token, { limit: 500 }));
        if (!sameAccount(page.main, t.mainAddress)) throw new VenueError({ kind: "malformed", message: ORDER_RECOVERY.checkFailed });
        noncesOf(t).observe(page);
        const match = matchOrderAttempt(attempt.body, page.history, attempt.lot, page.orders);
        if (!match || match.order_id > page.seq) return attempt;
        return journal.match(id, match);
      });
    },
    orders: async (): Promise<AccountOrdersView> => {
      const [c, page, fills] = await Promise.all([markets(), ordersOf(t), fillsOf(t)]);
      return viewOf(c, page, fills, t);
    },
    waitingTrades: async (marketId: string, signal?: AbortSignal) => {
      signal?.throwIfAborted();
      const terms = loaded?.lookup.get(marketId)?.terms;
      if (!terms) throw new WaitingTradesError("failed");
      let token: string | null = null; let renewed = false;
      return readWaitingTrades({ main: t.mainAddress, terms, read: async (offset, limit, stop) => {
        const renew = async () => {
          // An isolated read session keeps cancellation from affecting another
          // form's auth request. Its challenge is checked before any signature.
          const grant = await openSession(rest, binding, keyOf(t, unlockToReadMessage()), stop);
          stop.throwIfAborted();
          if (!sameAccount(grant.main, t.mainAddress)) throw new WaitingTradesError("failed");
          renewed = true; token = grant.token;
        };
        stop.throwIfAborted();
        token ??= sessionOf(t).cachedToken();
        if (!token) await renew();
        try { return await rest.orders(token!, { offset, limit }, stop); }
        catch (error) {
          stop.throwIfAborted();
          if (renewed || !(error instanceof VenueError) || !["bad_token", "missing_token"].includes(error.kind)) throw error;
          await renew();
          return rest.orders(token!, { offset, limit }, stop);
        }
      } }, signal);
    },
    // api.md §9: the account's recent fills, newest first.
    trades: async (): Promise<Trade[]> => {
      const c = await markets();
      const main = ss58(t.mainAddress);
      const page = await read(t, (token) => rest.accountTrades(token, { limit: PAGE }));
      const mine = page.trades.flatMap((w) =>
        resolve(c, w.market, (hit) =>
          toUserTrade({ ...w, maker: ss58(w.maker), taker: ss58(w.taker) }, hit.terms, hit.market, main)
        )
      );
      return mine.reverse();
    },
    balances: async (): Promise<Balance[]> => {
      const c = await markets();
      return balancesOf(c, t.mainAddress, await read(t, (token) => rest.balances(token)));
    },
    resultBalances: async (marketId: string, orderId: number, signal?: AbortSignal) => {
      signal?.throwIfAborted();
      // A completed trade already loaded its catalogue. Never start an unbounded
      // metadata lookup or trust coin decimals supplied by a result component.
      const market = loaded?.lookup.get(marketId)?.market;
      if (!market) throw new ResultBalanceError("failed");
      return readResultBalances({ main: t.mainAddress, orderId, assets: [market.baseAsset, market.quoteAsset],
        read: async (stop) => {
          stop.throwIfAborted();
          const cached = sessionOf(t).cachedToken();
          if (cached) {
            try { return await rest.balances(cached, undefined, stop); }
            catch (error) {
              stop.throwIfAborted();
              if (!(error instanceof VenueError) || !["bad_token", "missing_token"].includes(error.kind)) throw error;
            }
          }
          // This session belongs to this bounded read; cancelling it cannot
          // cancel another form's shared session or continue into a late read.
          const grant = await openSession(rest, binding, keyOf(t, unlockToReadMessage()), stop);
          stop.throwIfAborted();
          if (!sameAccount(grant.main, t.mainAddress)) throw new ResultBalanceError("failed");
          return rest.balances(grant.token, undefined, stop);
        },
      }, signal);
    },
    place: async (o: OrderArgs): Promise<WriteReply> => {
      const journal = orderJournal(t);
      return orderLock(journal.key, async () => {
        journal.assertClear();
        const { terms, market } = await entryOf(o.market.id);
        const checkApproval = () => {
          if (o.approvalValid && !o.approvalValid(market)) {
            throw new VenueError({ kind: "invalid", reason: "order_review_changed", message: ORDER_OPTIONS.checkAgain });
          }
        };
        const fields = orderFields(o, terms);
        const readiness = await readOrderReadiness(rest, undefined, chain.halted);
        assertOrderEntry(readiness);
        const key = keyOf(t, unlockToSignMessage());
        return withNonce(noncesOf(t).trading, async (nonce) => {
          await checkedChallenge(rest, binding, t.tradeAddress);
          // A slow session/nonce read must not carry an old approval to signing.
          if (!orderReadinessFresh(readiness)) assertOrderEntry(await readOrderReadiness(rest, undefined, chain.halted));
          const client_id = u8aToHex(globalThis.crypto.getRandomValues(new Uint8Array(16)));
          checkApproval();
          const body = await signOrder(binding, key, { main: t.mainAddress, proxy: t.tradeAddress, ...fields, nonce, client_id });
          checkApproval();
          journal.begin(body, Date.now(), terms.lot);
          let reply: WriteReply;
          try { reply = await rest.placeOrder(body); }
          catch (error) {
            if (error instanceof VenueError && definiteOrderFailure(error.kind)) {
              try { journal.refuse(client_id, { kind: error.kind, reason: error.reason, status: error.status }); }
              catch { throw new VenueError({ kind: "network", reason: "order_storage", message: ORDER_RECOVERY.storageAfterSend }); }
            }
            throw error;
          }
          let recorded;
          try { recorded = journal.reply(client_id, reply, orderReplyKnown(reply, body, terms.lot, terms.tick)); }
          catch { throw new VenueError({ kind: "network", reason: "order_storage", message: ORDER_RECOVERY.storageAfterSend }); }
          if (recorded.state === "pending") throw new VenueError({ kind: "network", reason: "order_pending", message: ORDER_RECOVERY.pending });
          return settled(reply, "POST /v1/orders");
        });
      });
    },
    // An order placed as above, and what it did read from the write's own reply. The terms are read
    // first: a read that failed after placing would report a placed order as failed (review of #44).
    trade: async (o: OrderArgs): Promise<FillSummary> => {
      const { terms } = await entryOf(o.market.id);
      const reply = await account(t).place(o);
      return fillSummary(reply, terms, o.side === "Bid" ? "buy" : "sell");
    },
    // api.md §5.2: an order is named by the seq of the entry that created it.
    cancel: async (orderId: string, control?: { beforeSign?: () => void; beforeSend?: () => void; signal?: AbortSignal }): Promise<WriteReply> => {
      control?.signal?.throwIfAborted();
      const journal = cancelJournal(t);
      return cancelLock(journal.key, () => transferDeadline(async stop => {
        const order_id = Number(orderId); journal.assertClear(order_id);
        stop.throwIfAborted();
        const key = keyOf(t, unlockToSignMessage());
        let attempt: CancelAttempt | undefined;
        let dispatched = false; let uncertain = false;
        const endpoint = `DELETE /v1/orders/${orderId}`;
        const unknown = () => new VenueError({ kind: "malformed", reason: "cancel_unknown", endpoint, message: STOP_TRADE.unknown });
        let reply: WriteReply;
        try {
          reply = await withNonce(noncesOf(t).trading, async nonce => {
            await checkedChallenge(rest, binding, t.tradeAddress, stop);
            stop.throwIfAborted(); control?.beforeSign?.();
            const body = await signCancel(binding, key, { main: t.mainAddress, proxy: t.tradeAddress, order_id, nonce });
            stop.throwIfAborted();
            attempt ??= journal.begin(order_id, Date.now());
            control?.beforeSend?.();
            dispatched = true; uncertain = true;
            try { return await rest.cancelOrder(body, stop); }
            catch (error) {
              // Do not pass a contradictory bad_nonce to withNonce.
              if (!confirmedCancelRefusal(error)) throw unknown();
              uncertain = false;
              throw error;
            }
          });
          stop.throwIfAborted();
          if (reply.rejected) {
            if (!consistentRejection(reply, order_id)) throw unknown();
            uncertain = false;
            throw rejection(reply.rejected, endpoint);
          }
          if (!confirmedStop(reply, order_id)) throw unknown();
        } catch (error) {
          if (!stop.aborted && attempt && (!dispatched || !uncertain))
            dispatched ? journal.finish(attempt.id, "refused", null, cancelCameTooLate(error) ? "missing" : undefined) : journal.finish(attempt.id, "unsent");
          throw error;
        }
        journal.finish(attempt!.id, "stopped", reply);
        return reply;
      }, STOP_TRADE_TIMEOUT_MS, control?.signal));
    },
    // api.md §5.2a: one market's resting orders, or every market's when none is named.
    cancelAll: async (marketId?: string): Promise<WriteReply> => {
      const key = keyOf(t, unlockToSignMessage());
      const market = marketId === undefined ? undefined : venueMarketId(marketId);
      const reply = await withNonce(noncesOf(t).trading, async (nonce) => {
        await checkedChallenge(rest, binding, t.tradeAddress);
        const body = await signBulkCancel(binding, key, { main: t.mainAddress, proxy: t.tradeAddress, market, nonce });
        try { return await rest.cancelAll(body); }
        catch (error) {
          if (confirmedCancelRefusal(error)) throw error;
          throw new VenueError({ kind: "malformed", endpoint: "DELETE /v1/orders", message: TERMINAL.unchecked });
        }
      });
      if (reply.rejected !== null && !consistentRejection(reply, 0))
        throw new VenueError({ kind: "malformed", endpoint: "DELETE /v1/orders", message: TERMINAL.unchecked });
      return settled(reply, "DELETE /v1/orders");
    },
    withdrawalAttempts: () => withdrawalRequests(config, t.mainAddress, deps.orderStorage).read(),
    /** Only for a list that cannot be read. The old text is kept beside it. */
    resetWithdrawalAttempts: async (): Promise<void> => {
      const journal = withdrawalRequests(config, t.mainAddress, deps.orderStorage);
      await (deps.orderLock ?? withDepositLock)(journal.key, async () => journal.reset());
    },
    withdrawals: () => withdrawalsOf(t),
    deposits: () => depositsOf(t.mainAddress),
    // api.md §5.3: signed by the main account, here its wallet, with the next nonce of its withdrawal counter.
    withdraw: async (w: { asset: string; amount: string; checked?: readonly number[] }, main: VenueKey, control?: { beforeSign?: () => void; beforeSend?: () => void }): Promise<WriteReply> => {
      const c = await markets();
      const asset = c.assets.find((a) => a.id === w.asset) ?? refuse(SEND_TO_WALLET.coinDetails);
      if (!asset.ticker.trim() || !Number.isInteger(asset.decimal) || asset.decimal < 0 || asset.decimal > 38)
        refuse(SEND_TO_WALLET.coinDetails);
      // Cut to the asset's places, never rounded up past the balance it came from.
      const amount = floorUnits(w.amount, asset.decimal) ?? refuse(SEND_TO_WALLET.amountError);
      if (amount === 0n) refuse(SEND_TO_WALLET.amountError);
      const journal = withdrawalRequests(config, t.mainAddress, deps.orderStorage);
      const units = amount.toString();
      const keeper = noncesOf(t).withdrawal;
      const lock = deps.orderLock ?? withDepositLock;
      return withNonce(keeper, async candidate => {
        const past = journal.available(w.asset, units, w.checked);
        const nonce = Math.max(candidate, (past.at(-1)?.nonce ?? 0) + 1);
        keeper.observe(nonce);
        await assertSendsOpen(rest);
        await checkedChallenge(rest, binding, t.tradeAddress);
        control?.beforeSign?.();
        const body = await signWithdraw(binding, main, { main: t.mainAddress, asset: w.asset, amount, nonce });
        // The wallet prompt can stay open. Recheck the journal under the tab lock after it returns.
        return lock(journal.key, async () => {
          journal.begin({ main: body.main, asset: body.asset, amount: body.amount, nonce,
            ticker: asset.ticker, decimals: asset.decimal, state: "pending", seq: null });
          try { control?.beforeSend?.(); }
          catch (error) { journal.finish(nonce, "unsent"); throw error; }
          let reply: WriteReply;
          try {
            reply = await transferDeadline(signal => rest.requestWithdrawal(body, signal), 45_000);
            if (!consistentWithdrawalReply(reply, body.asset, units))
              throw new VenueError({ kind: "malformed", endpoint: "POST /v1/withdrawals", message: SEND_TO_WALLET.pending });
            settled(reply, "POST /v1/withdrawals");
          } catch (error) {
            if (withdrawalRefused(error)) journal.finish(nonce, "refused", null, withdrawalWhy(error));
            else if (error instanceof VenueError && error.kind === "bad_nonce") {
              // withNonce retries a definite stale nonce. A contradictory status stays pending.
              throw new VenueError({ kind: "malformed", endpoint: error.endpoint, message: SEND_TO_WALLET.pending });
            }
            throw error;
          }
          journal.finish(nonce, "requested", reply.seq);
          return reply;
        });
      });
    },
    // api.md §7: a leaf's claim, with the proof the gateway serves this account; any wallet may submit it.
    claim: async (leaf: { snapshotId: number; index: number; asset?: string; units?: string }): Promise<Extrinsic> => {
      const proof = await read(t, (token) => rest.withdrawalProof(token, leaf.snapshotId, leaf.index));
      if (proof.snapshot_id !== leaf.snapshotId || proof.index !== leaf.index || !sameAccount(proof.account, t.mainAddress) ||
        !proof.accepted || proof.status === "revoked" || (leaf.asset !== undefined && proof.asset !== leaf.asset) ||
        (leaf.units !== undefined && proof.amount !== leaf.units)) throw Error(COLLECT.quoteChanged);
      return calls.claimWithdrawal(proof.snapshot_id, proof.withdrawal, proof.proof);
    },
  });

  type Failure = (error: VenueError) => void;
  // Streams back after a drop are announced once, together (helpers/streamHealth), so what no
  // stream carries is read again in one round.
  let reconnected: ReturnType<typeof setTimeout> | undefined;
  const announce = () => {
    clearTimeout(reconnected);
    reconnected = setTimeout(notifyStreamReconnected, 1_000);
  };
  // api.md §12: a stream rides out what clears by itself, and says once when it has stopped for good.
  const follow = <N extends StreamName>(o: StreamOptions<N>, onFailure?: Failure) => {
    let said = false;
    let dropped = false;
    return openStream({
      ...o,
      transport,
      onChange: (view) => {
        if (view.status === "failed" && view.error && !said) onFailure?.(view.error);
        if (view.status === "failed") said = true;
        if (view.status === "reconnecting") dropped = true;
        if (view.status === "live" && dropped) announce();
        if (view.status === "live") dropped = false;
        o.onChange(view);
      },
    });
  };
  const hitOf = (market: string) => loaded?.lookup.get(market);

  // api.md §12: each stream's state in the app's types, every time it changes. The market streams
  // need the catalogue loaded first, as every screen that shows them already has it.
  const watch = {
    book: (marketId: string, onBook: (book: Book) => void, onFailure?: Failure) =>
      follow(
        {
          name: "book",
          url: url("book", marketId),
          resync: () => rest.book(venueMarketId(marketId), BOOK_DEPTH),
          onChange: ({ state }) => {
            const hit = hitOf(marketId);
            if (state && hit) onBook({ bids: toLevels(state.bids, hit.terms), asks: toLevels(state.asks, hit.terms) });
          },
        },
        onFailure
      ),
    // The fills newest first, as recentTrades gives them.
    trades: (marketId: string, onTrades: (trades: PublicTrade[]) => void, onFailure?: Failure) =>
      follow(
        {
          name: "trades",
          url: url("trades", marketId),
          resync: () => rest.trades(venueMarketId(marketId)),
          onChange: ({ state }) => {
            const hit = hitOf(marketId);
            if (state && hit) onTrades(state.trades.map((w) => toPublicTrade(w, hit.terms)).reverse());
          },
        },
        onFailure
      ),
    // Every market's ticker, on one socket.
    tickers: (onTickers: (tickers: Ticker[]) => void, onFailure?: Failure) =>
      follow(
        {
          name: "ticker",
          url: url("ticker"),
          onChange: ({ state }) => {
            if (!state) return;
            const tickers = Object.values(state.tickers).flatMap((w) => {
              const hit = hitOf(w.market);
              return hit ? [toTicker(w, hit.terms)] : [];
            });
            onTickers(tickers);
          },
        },
        onFailure
      ),
    // The orders stream says when; GET /orders, with its history, is what is shown. Reads are
    // coalesced, and a page never replaces a newer one.
    orders: (t: Trader, onOrders: (orders: AccountOrdersView) => void, onFailure?: Failure) => {
      let shown = -1;
      let running: Promise<AccountOrders> | null = null;
      let again = false;
      const missed = (error: unknown) => {
        // The session ran out while the socket stayed up. The page has to ask for the key.
        if (error instanceof VenueError && error.kind === "locked") onFailure?.(error);
        else console.warn(`[venue] the account's orders were not read: ${toastTitle(error)}`);
      };
      const pull = (): Promise<AccountOrders> => {
        if (running) {
          again = true;
          return running;
        }
        const reading = Promise.all([markets(), ordersOf(t), fillsOf(t)]).then(([c, page, fills]) => {
          if (page.seq >= shown) {
            shown = page.seq;
            onOrders(viewOf(c, page, fills, t));
          }
          return page;
        });
        running = reading.finally(() => {
          running = null;
          if (!again) return;
          again = false;
          pull().catch(missed);
        });
        return running;
      };
      return follow(
        {
          name: "orders",
          url: url("orders"),
          token: (refused) => sessionOf(t).token(refused),
          resync: () => pull().then((page) => ({ seq: page.seq, main: page.main, orders: page.orders })),
          onChange: ({ state }) => {
            if (state && state.seq > shown) pull().catch(missed);
          },
        },
        onFailure
      );
    },
    balances: (t: Trader, onBalances: (balances: Balance[]) => void, onFailure?: Failure) =>
      follow(
        {
          name: "balances",
          url: url("balances"),
          token: (refused) => sessionOf(t).token(refused),
          resync: () => read(t, (token) => rest.balances(token)),
          onChange: ({ state, stale, status }) => {
            if (!state || !loaded || stale || status !== "live") return;
            let balances: Balance[];
            try { balances = balancesOf(loaded, t.mainAddress, state); }
            catch (error) {
              if (error instanceof VenueError) { onFailure?.(error); return; }
              throw error;
            }
            onBalances(balances);
          },
        },
        onFailure
      ),
  };

  return {
    markets,
    tradeSnapshotAnchor: chain.tradeSnapshotAnchor,
    tradeSnapshotPage: chain.tradeSnapshotPage,
    blockTimeMs: async (): Promise<number | null> => await chain.blockTimeMs?.() ?? null,
    // Venue ruling 82: whether the forced exit is open, and if not why, in plain words (exitStatus.ts).
    // Public: no session, no account. For the exit screen of sprint 19; no screen reads it yet. A
    // failed read, or a runtime with no exit yet, is "unavailable" in the deck's words, never thrown
    // with the chain's sentence.
    exitStatus: async () => {
      let record;
      try {
        record = await chain.exitRecord();
      } catch (error) {
        return exitUnavailable(error);
      }
      return exitStatusOf(exitGate(record), record);
    },
    ticker: async (marketId: string): Promise<Ticker> => {
      const { terms } = await entryOf(marketId);
      return toTicker(await rest.ticker(terms.venueId), terms);
    },
    book: (marketId: string, depth: 20 | 200 = BOOK_DEPTH, signal?: AbortSignal): Promise<Book> => {
      const read = async (stop?: AbortSignal) => {
        const { terms } = await entryOf(marketId);
        stop?.throwIfAborted();
        const book = await rest.book(terms.venueId, depth, stop);
        if (book.market !== terms.venueId) throw new VenueError({ kind: "malformed", message: TERMINAL.deepError });
        return { bids: toLevels(book.bids, terms), asks: toLevels(book.asks, terms) };
      };
      return publicRead(read, () => new VenueError({
        kind: "network", message: depth === 200 ? TERMINAL.deepError : SIMPLE_TRADE.pricesUnavailable,
      }), signal);
    },
    // api.md §8: a market's fills arrive oldest first; the app lists the newest first.
    recentTrades: async (marketId: string, limit: number): Promise<PublicTrade[]> => {
      const { terms } = await entryOf(marketId);
      return (await rest.trades(terms.venueId, limit)).trades.map((w) => toPublicTrade(w, terms)).reverse();
    },
    recentPrices: async (marketId: string, signal?: AbortSignal) => {
      signal?.throwIfAborted();
      // Simple selects a market from this already-loaded catalogue. Do not
      // start an unbounded chain metadata read for a supplementary chart.
      const terms = loaded?.lookup.get(marketId)?.terms;
      if (!terms) throw new VenueError({ kind: "invalid", message: RECENT_PRICES.missingMarket });
      return readRecentPrices(rest, terms, signal);
    },
    account,
    watch,
    forget,
    // The settlement pallet's calls, for the funding wallet to sign, and the chain's one connection.
    calls,
    deviceSetup: createDeviceRegistration({ config, api: () => chainConnection(config.rpcUrl), rest, calls }),
    deviceAccess: (main: string) => readDeviceAccess(chainConnection(config.rpcUrl), config, main),
    depositProgress: (nonce: string, signal?: AbortSignal) => readDepositProgress(rest, nonce, signal),
    depositAnchor: (signal?: AbortSignal) => readDepositAnchor(chainConnection(config.rpcUrl), config, signal),
    depositRecovery: (main: string) => createDepositRecovery({ main, config,
      lookup: (attempt, signal) => readDepositReceipt(chainConnection(config.rpcUrl), config, attempt, signal) }),
    depositNode: (main: string, url: string, signal: AbortSignal) => createDepositNodeReader({ main, config, url, signal }),
    orderReadiness: (signal?: AbortSignal) => readOrderReadiness(rest, signal, chain.halted),
    removalNode: (main: string, url: string, signal: AbortSignal) => createRemovalNodeReader({ config, main, url, signal }),
    removalFee: async (main: string, proxy: string) => (await quoteRemovalFee(chainConnection(config.rpcUrl), config, main, proxy, calls)).quote,
    deviceRemoval: (main: string) => createDeviceRemoval({
      config, main,
      read: (proxy, request, signal) => readDeviceLink(chainConnection(config.rpcUrl), config, main, proxy, request, signal),
      prepare: async (proxy, wallet, review) => {
        const { call, quote } = await quoteRemovalFee(chainConnection(config.rpcUrl), config, main, proxy, calls);
        assertRemovalFeeReview(review, quote);
        const signed = await call.signAsync(wallet.address, { signer: wallet.signer, tip: 0 });
        return { hash: signed.hash.toHex(), send: () => sendRemoval(signed) };
      },
    }),
    connection: () => chainConnection(config.rpcUrl),
    // An asset of the loaded catalogue, for what must answer at once (a fee quote's call).
    loadedAsset: (id: string) => loaded?.assets.find((a) => a.id === id),
    registered: (mainAddress: string) => chain.registered(mainAddress),
    // The chain's record of trading keys, in the SS58 format the app's address was written in.
    fundingAccount: (tradeAddress: string) => chain.ownerOf(tradeAddress),
    tradingAccounts: (mainAddress: string) => chain.proxiesOf(mainAddress),
    walletHoldings: async (mainAddress: string) => chain.walletHoldings(mainAddress, (await markets()).assets),
    holdings: async (mainAddress: string) => chain.holdings(mainAddress, (await markets()).assets),
  };
};

export type VenueService = ReturnType<typeof createVenueService>;

let instance: VenueService | null = null;
let preparing: Promise<boolean> | undefined;
let rejectedRpc = false;

// Select only at session startup. The existing gateway authentication, snapshots
// and durable per-venue journals are then opened through the regular service.
export function prepareVenueRpc(): Promise<boolean> {
  const secondary = import.meta.env.VITE_VENUE_FALLBACK_RPC_URL;
  if (!secondary || instance) return Promise.resolve(true);
  if (!venueConfig.ok) return Promise.resolve(false);
  const { config } = venueConfig;
  preparing ??= selectSessionRpc(config.rpcUrl, secondary, config).then(selected => {
    if (!selected) { rejectedRpc = true; return false; }
    if (!instance) instance = createVenueService({config: {...config, rpcUrl:selected}, freshSession:true});
    return true;
  });
  return preparing;
}

// The app's venue, from src/config/venue.ts; a setting that is missing or malformed is named.
export const venueService = (): VenueService => {
  if (rejectedRpc) throw new VenueError({kind:"network", message:"No verified RPC is available."});
  if (instance) return instance;
  if (!venueConfig.ok) {
    throw new VenueError({ kind: "config", message: `The venue is not configured: ${venueConfig.problems.join("; ")}.` });
  }
  instance = createVenueService({ config: venueConfig.config });
  return instance;
};

// What kind of failure a venue call ended in, for screens that word it themselves (src/copy): the
// gateway's reason name, or for a logged rejection the core's sentence (rejectionText), never shown raw.
export type ActionFailure = { kind: string; message: string; reason: string | null; status: number | null };
export const failureOf = (e: unknown): ActionFailure =>
  e instanceof VenueError
    ? { kind: e.kind, message: e.message, reason: e.reason, status: e.status }
    : { kind: "unknown", message: "", reason: null, status: null };
