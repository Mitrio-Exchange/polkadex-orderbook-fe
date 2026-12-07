import type {
  Order,
  OrderSide,
  OrderType,
  Transaction,
} from "@orderbook/core/utils/orderbookService";
import type { NotificationPayload } from "@orderbook/core/providers/public/settings";
import { describeFill, fillTitle, formatQty } from "@orderbook/core/helpers/fillReport";
import { transferLink } from "@/lib/routes/wallet";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { TRADE_NOTICES as N } from "@/copy/tradeNotices";
import { DEVICE_SETUP } from "@/copy/deviceSetup";
import { TERMS } from "@/copy/terms";
import { TRANSFER_STATUS } from "@/copy/transferStatus";
import { transferStatusKind, type TransferDirection } from "@/lib/wallet/transferStatus";
import type { OrderResult } from "@/lib/trade/orderOptions";

/*
 * Fill notices report `filledQuantity`, never `quantity` (the size the order was
 * PLACED at). Both used `quantity`, so a partial fill with a cancelled remainder
 * was announced as a complete one. Ported from OFE 2026-10-02; see
 * helpers/fillReport.ts.
 *
 * Every href comes from the route modules (lib/routes). Literal paths here had
 * gone dead: `/transfer/PDEX` matched no route and `?tab=openOrders` named no
 * History tab (review 2026-11-18, 3.1 C2 and C3). notifications.test.ts checks
 * each href with `isAppPath` (lib/routes/appPaths.ts), the route list App.tsx's
 * route modules define, and that every History link names a tab.
 *
 * claimTransfer, customTransfer, removeTradingAccount and claimReward were
 * deleted in sprint 1: nothing emitted them. Links already stored by older
 * versions are mapped on read (lib/routes/notificationHref.ts).
 */
function tradeLabel(side: OrderSide, type: OrderType) {
  if (type === "MARKET") return side === "Ask" ? N.sellNow : N.buyNow;
  return side === "Ask" ? N.sellAtPrice : N.buyAtPrice;
}

function coinSize(amount: unknown, ticker: string) {
  const text = formatQty(amount);
  return text === null ? ticker : text + " " + ticker;
}

function requestText(side: OrderSide, amount: unknown, base: string, quote: string) {
  const describe = side === "Ask" ? N.sellRequest : N.buyRequest;
  return describe(coinSize(amount, base), quote);
}

function traded(order: Order, closed: boolean) {
  return describeFill({ order, baseTicker: order.market.baseAsset.ticker, quoteTicker: order.market.quoteAsset.ticker, closed });
}

function fillNotice(order: Order, closed: boolean): NotificationPayload {
  return {
    category: "General",
    message: fillTitle({ order, tradeLabel: tradeLabel(order.side, order.type) }),
    description: traded(order, closed),
    type: "Information",
    href: historyLink(closed ? HISTORY_TAB.orders : HISTORY_TAB.open),
  };
}

function transferNotice(tx: Transaction, direction: TransferDirection): NotificationPayload {
  const adding = direction === "deposit";
  const kind = transferStatusKind(tx.status, direction);
  const finished = kind === "added" || kind === "collected";
  return {
    category: "General",
    message: N.title(adding ? TERMS.addFunds : TERMS.sendToWallet, coinSize(tx.amountText ?? tx.amount, tx.asset.ticker)),
    description: TRANSFER_STATUS[kind],
    type: finished ? "Success" : kind === "failed" ? "Error" : "Information",
    href: historyLink(adding ? HISTORY_TAB.deposits : HISTORY_TAB.withdrawals),
  };
}

export const NOTIFICATIONS = {
  placeOrder(side: OrderSide, type: OrderType, quantity: number | string, base: string, quote: string,
    result: OrderResult = "resting"): NotificationPayload {
    const waits = result === "resting" || result === "restingPart";
    return {
      category: "General",
      message: N.title(tradeLabel(side, type), ORDER_OPTIONS.result[result]),
      description: requestText(side, quantity, base, quote),
      type: waits ? "Success" : "Information",
      href: historyLink(waits ? HISTORY_TAB.open : HISTORY_TAB.orders),
    };
  },
  cancelOrder(order: Order): NotificationPayload {
    const filled = formatQty(order.filledQuantity);
    return {
      category: "General",
      message: N.title(tradeLabel(order.side, order.type), N.cancelled),
      description: filled !== null && filled !== "0" ? traded(order, true)
        : requestText(order.side, order.quantity, order.market.baseAsset.ticker, order.market.quoteAsset.ticker),
      type: "Information",
      href: historyLink(HISTORY_TAB.orders),
    };
  },
  partialFilledOrder: (order: Order) => fillNotice(order, false),
  filledOrder: (order: Order) => fillNotice(order, true),
  transferToTradingAccount: (tx: Transaction) => transferNotice(tx, "deposit"),
  transferToFundingAccount: (tx: Transaction) => transferNotice(tx, "withdrawal"),
  newTradingAccount: (): NotificationPayload => ({
    category: "General",
    message: DEVICE_SETUP.done,
    description: N.nextFunds,
    type: "Success",
    href: transferLink("to-trading"),
  }),
};
