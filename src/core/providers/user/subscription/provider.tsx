"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useUserAccounts } from "@aksumite/react-providers";
import {
  Balance,
  Order,
  PublicTrade,
  Ticker,
} from "@orderbook/core/utils/orderbookService";
import {
  venueService,
  type AccountOrdersView,
  type Book,
  type Trader,
} from "@orderbook/core/utils/orderbookService/venue/service";
import { useQueryClient } from "@tanstack/react-query";
import {
  QUERY_KEYS,
  NOTIFICATIONS,
  RECENT_TRADES_LIMIT,
} from "@orderbook/core/constants";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { decimalPlaces, getCurrentMarket } from "@orderbook/core/helpers";

import type { VenueError } from "@/venue/errors";
import { SHELL } from "@/copy/shell";
import { onKeyOpened, setLockedOut } from "@/lib/account/lockedOut";
import { streamNotice } from "@/lib/notify/streamNotice";

import { useProfile } from "../profile";
import { useSettingsProvider } from "../../public/settings";

import * as T from "./types";
import { useRefetchOnReconnect } from "../../../hooks/useRefetchOnReconnect";
import { dayChange } from "../../../helpers/dayChange";
import { pairOrUndefined } from "../../../helpers/keyringPair";
import { orderUpdateNotice } from "./orderUpdateNotice";
import { createNoticeDedupeStore, shouldAnnounceOrderState } from "./noticeDedupe";
import { changedOrders, type OrderBaseline } from "./orderChanges";

// What the orders stream leaves stale for the screens that read it on demand.
const HISTORY = new Set(["orderHistory", "tradeHistory"]);

/**
 * The venue's streams, written into the caches the hooks read (venue api.md
 * §12): the book and the trades of the market in view, every ticker, and the
 * account's orders and balances. Each stream starts again from its own
 * snapshot after a drop.
 */
export const SubscriptionProvider: T.SubscriptionComponent = ({
  children,
  marketId,
}) => {
  const queryClient = useQueryClient();
  const path = usePathname();
  const { onHandleError, onHandleInfo, onPushNotification } =
    useSettingsProvider();
  const { isReady, markets } = useOrderbookService();
  const {
    selectedAddresses: { tradeAddress, mainAddress },
  } = useProfile();
  const { wallet } = useUserAccounts();

  const isTradingPage = path.startsWith("/trading");
  const marketName = isTradingPage ? marketId : null;
  const market = getCurrentMarket(markets, marketName)?.id;

  // Caller-owned dedupe state for order notices: one per provider, never per render.
  const noticeDedupe = useRef(createNoticeDedupeStore());
  // The account's orders as last shown, so a notice is owed only for what moved.
  const seenOrders = useRef<OrderBaseline>(null);
  // The keyring as of the latest render, read when a stream signs its session.
  const walletRef = useRef(wallet);
  walletRef.current = wallet;

  const onOrderUpdates = useCallback(
    (view: AccountOrdersView) => {
      try {
        const openOrdersKey = QUERY_KEYS.openOrders(tradeAddress);

        /*
         * WHAT TO TELL THE USER IS DECIDED HERE, OUTSIDE THE CACHE UPDATER.
         * Ported from OFE 2026-10-02 (orderUpdateNotice.ts, noticeDedupe.ts).
         *
         * The venue streams no order events: its orders stream says the
         * account's orders changed, and the read that follows carries the
         * account's newest orders. Every row that moved since the last read is
         * one event, so an order that filled INSTANTLY (never resting) is
         * announced too, and no fill is decided by the cached row.
         */
        const held = queryClient.getQueryData<Order[]>(openOrdersKey) ?? [];
        const { changed, baseline } = changedOrders(seenOrders.current, view.history);
        seenOrders.current = baseline;

        for (const payload of changed) {
          const previousOrder = held.find(
            (order) => order.orderId === payload.orderId
          );
          const notice = shouldAnnounceOrderState(noticeDedupe.current, payload)
            ? orderUpdateNotice(payload, previousOrder)
            : ({ kind: "none", reason: "duplicate delivery" } as const);

          if (notice.kind === "cancelled") {
            onPushNotification(NOTIFICATIONS.cancelOrder(payload));
          } else if (notice.kind !== "none") {
            const notf =
              notice.kind === "filled"
                ? NOTIFICATIONS.filledOrder(payload)
                : NOTIFICATIONS.partialFilledOrder(payload);
            onPushNotification(notf);
            onHandleInfo?.(notf.message, notf.description);
          }
        }

        // Open Orders, whole from the read. PURE from here on: the cache only takes it.
        queryClient.setQueryData(openOrdersKey, view.open);
        queryClient.setQueryData(QUERY_KEYS.openOrders(mainAddress, true), view.open);
        void queryClient.invalidateQueries({
          predicate: ({ queryKey }) => HISTORY.has(String(queryKey[1])),
        });
      } catch {
        onHandleError(SHELL.newTradesFailed);
      }
    },
    [
      onHandleError,
      queryClient,
      tradeAddress,
      mainAddress,
      onHandleInfo,
      onPushNotification,
    ]
  );

  const onRecentTradeUpdates = useCallback(
    (trades: PublicTrade[]) => {
      if (!market) return;
      // The stream's own list, newest first, bounded to what the initial query fetches.
      queryClient.setQueryData(
        QUERY_KEYS.recentTrades(market),
        trades.slice(0, RECENT_TRADES_LIMIT)
      );
    },
    [market, queryClient]
  );

  const onOrderbookUpdates = useCallback(
    (book: Book) => {
      // Every book message is the whole of its best levels (venue api.md §12),
      // as [price, size] text, the shape useOrderbook's query stores.
      if (market) queryClient.setQueryData(QUERY_KEYS.orderBook(market), book);
    },
    [market, queryClient]
  );

  const onTickerUpdates = useCallback(
    (tickers: Ticker[]) => {
      queryClient.setQueryData(QUERY_KEYS.tickers(), (prevData?: Ticker[]) => {
        const newTickers = [...(prevData || [])];
        for (const ticker of tickers) {
          const idx = newTickers.findIndex((x) => x.market === ticker.market);
          const market = markets?.find((market) => market.id === ticker.market);
          const pricePrecision = decimalPlaces(market?.price_tick_size || 0);
          // Same rule as the initial fetch: see helpers/dayChange.ts.
          const newTickersData = {
            ...ticker,
            ...dayChange(ticker.open, ticker.close, pricePrecision),
          };
          if (idx < 0) newTickers.push(newTickersData);
          else newTickers[idx] = newTickersData;
        }
        return newTickers;
      });
    },
    [markets, queryClient]
  );

  const onBalanceUpdate = useCallback(
    (sourceWallet: string, balances: Balance[]) => {
      if (sourceWallet !== mainAddress) return;
      // Every balances message is the account's whole list (venue api.md §12).
      queryClient.setQueryData(QUERY_KEYS.tradingBalances(mainAddress), balances);
    },
    [mainAddress, queryClient]
  );

  // A stream that cannot go on as configured: no trading key here, or one the
  // chain no longer knows. What clears by itself is ridden out, not reported.
  const onStreamFailure = useCallback(
    (error: VenueError) => {
      // A locked key is not a failure: the page asks the person to open it (LockedNotice).
      if (error.kind === "locked") setLockedOut(true);
      else onHandleError(streamNotice(error));
    },
    [onHandleError]
  );

  // The account's streams stopped for the locked key. They start again when it is open.
  const [keyOpenings, setKeyOpenings] = useState(0);
  useEffect(() => onKeyOpened(() => setKeyOpenings((count) => count + 1)), []);
  useEffect(() => () => setLockedOut(false), [mainAddress, tradeAddress]);

  /*
    HANDLERS ARE READ THROUGH REFS, AND THAT IS THE WHOLE FIX (learnings 7.2a).

    Every subscription effect below used to list its handler in its dependency
    array, e.g. `}, [tradeAddress, isReady]`. Those handlers are
    useCallbacks that close over the settings provider's toast callbacks, whose
    context value is rebuilt on every render - so the handler identity changed on
    every render, and the effect tore down and re-created the very channel that
    had just delivered an update.

    THE ACT OF NOTIFYING THE USER DESTROYED THE SUBSCRIPTION. Anything arriving
    in the gap was lost, which is why a fill would only appear after switching
    tabs and back: the 30-second poll and the focus refetch were the only things
    correcting the display.

    A subscription's lifetime depends on WHAT IT SUBSCRIBES TO - an address, a
    market, whether the transport is ready. Never on the function that handles
    its messages. Reading the handler through a ref lets each dependency array
    state only what it means.

    scripts/../src/core/providers/user/subscription/subscriptionDeps.test.ts
    asserts this at source level, because the defect lives in the SHAPE of the
    code and not in its output - review passed it eight times.
  */
  const onRecentTradeUpdatesRef = useRef(onRecentTradeUpdates);
  onRecentTradeUpdatesRef.current = onRecentTradeUpdates;
  const onOrderbookUpdatesRef = useRef(onOrderbookUpdates);
  onOrderbookUpdatesRef.current = onOrderbookUpdates;
  const onOrderUpdatesRef = useRef(onOrderUpdates);
  onOrderUpdatesRef.current = onOrderUpdates;
  const onTickerUpdatesRef = useRef(onTickerUpdates);
  onTickerUpdatesRef.current = onTickerUpdates;
  const onBalanceUpdateRef = useRef(onBalanceUpdate);
  onBalanceUpdateRef.current = onBalanceUpdate;
  const onStreamFailureRef = useRef(onStreamFailure);
  onStreamFailureRef.current = onStreamFailure;

  // Refetch what no stream carries after a dropped connection (missed events are gone).
  useRefetchOnReconnect(queryClient);

  // Recent trades
  useEffect(() => {
    if (!isReady || !market) return;

    const stream = venueService().watch.trades(
      market,
      (...args: Parameters<typeof onRecentTradeUpdates>) =>
        onRecentTradeUpdatesRef.current(...args),
      (error) => onStreamFailureRef.current(error)
    );
    return () => stream.close();
  }, [isReady, market]);

  // Orderbook
  useEffect(() => {
    if (!isReady || !market) return;

    const stream = venueService().watch.book(
      market,
      (...args: Parameters<typeof onOrderbookUpdates>) =>
        onOrderbookUpdatesRef.current(...args),
      (error) => onStreamFailureRef.current(error)
    );
    return () => stream.close();
  }, [isReady, market]);

  // Tickers, every market's on one socket
  useEffect(() => {
    if (!isReady) return;

    const stream = venueService().watch.tickers(
      (...args: Parameters<typeof onTickerUpdates>) =>
        onTickerUpdatesRef.current(...args),
      (error) => onStreamFailureRef.current(error)
    );
    return () => stream.close();
  }, [isReady]);

  // Open orders, order history and fills, through the trading key's session
  useEffect(() => {
    if (!isReady || !mainAddress || !tradeAddress) return;

    const trader: Trader = {
      mainAddress,
      tradeAddress,
      pair: () => pairOrUndefined(walletRef.current, tradeAddress),
    };
    // Another account, or the same one after a gap: its first read is the baseline.
    seenOrders.current = null;
    const stream = venueService().watch.orders(
      trader,
      (...args: Parameters<typeof onOrderUpdates>) =>
        onOrderUpdatesRef.current(...args),
      (error) => onStreamFailureRef.current(error)
    );
    return () => stream.close();
  }, [isReady, mainAddress, tradeAddress, keyOpenings]);

  // Balances, through the trading key's session
  useEffect(() => {
    if (!isReady || !mainAddress || !tradeAddress) return;

    const trader: Trader = {
      mainAddress,
      tradeAddress,
      pair: () => pairOrUndefined(walletRef.current, tradeAddress),
    };
    const stream = venueService().watch.balances(
      trader,
      balances => onBalanceUpdateRef.current(mainAddress, balances),
      (error) => onStreamFailureRef.current(error)
    );
    return () => stream.close();
  }, [isReady, mainAddress, tradeAddress, keyOpenings]);

  return <>{children}</>;
};
