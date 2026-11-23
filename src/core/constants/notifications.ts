import {
  Order,
  OrderSide,
  OrderType,
  Transaction,
} from "@orderbook/core/utils/orderbookService";
import { NotificationPayload } from "@orderbook/core/providers/public/settings";
import { describeFill, fillTitle } from "@orderbook/core/helpers/fillReport";
import { transferLink } from "@/lib/routes/wallet";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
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
export const NOTIFICATIONS = {
  /*
    What the order did, from the write's own reply (lib/trade/orderOptions.ts orderResult). Only one
    that rests is "placed" and links to the open orders; one that rests nowhere says what the toast
    says and links to the order history it is in (review of #44).
  */
  placeOrder: (
    _side: OrderSide,
    _type: OrderType,
    quantity: number | string,
    baseTicker: string,
    quoteTicker: string,
    result: OrderResult = "resting"
  ): NotificationPayload => {
    const isSell = _side === "Ask";
    const side = isSell ? "Sell" : "Buy";
    const type = _type.charAt(0) + _type.toLowerCase().slice(1);
    const rests = result === "resting" || result === "restingPart";
    const order = `${side.toLowerCase()} order for ${quantity} ${baseTicker} by using ${quoteTicker}.`;
    return {
      category: "General",
      message: result === "resting" ? `${type} ${side} Order Placed 🎉` : `${type} ${side}: ${ORDER_OPTIONS.result[result]}`,
      description: rests ? `Placed exchange ${type.toLowerCase()} ${order}` : `${type} ${order}`,
      type: rests ? "Success" : "Information",
      href: historyLink(rests ? HISTORY_TAB.open : HISTORY_TAB.orders),
    };
  },
  cancelOrder: (order: Order): NotificationPayload => {
    const isSell = order.side === "Ask";
    const type = order.type.charAt(0) + order.type.toLowerCase().slice(1);
    const side = isSell ? "Sell" : "Buy";
    return {
      category: "General",
      message: `${type} ${side} Order Cancelled`,
      description: `Cancelled exchange ${type.toLowerCase()} ${side.toLowerCase()} order for ${order.quantity} ${order.market.baseAsset.ticker}.`,
      type: "Information",
      href: historyLink(HISTORY_TAB.orders),
    };
  },
  partialFilledOrder: (order: Order): NotificationPayload => {
    const isSell = order.side === "Ask";
    const type = order.type.charAt(0) + order.type.toLowerCase().slice(1);
    const side = isSell ? "Sell" : "Buy";
    return {
      category: "General",
      message: fillTitle({ order, typeLabel: type, sideLabel: side, closed: false }),
      description: describeFill({
        order,
        baseTicker: order.market.baseAsset.ticker,
        quoteTicker: order.market.quoteAsset.ticker,
        closed: false,
      }),
      type: "Information",
      href: historyLink(HISTORY_TAB.open),
    };
  },
  filledOrder: (order: Order): NotificationPayload => {
    const isSell = order.side === "Ask";
    const type = order.type.charAt(0) + order.type.toLowerCase().slice(1);
    const side = isSell ? "Sell" : "Buy";
    return {
      category: "General",
      // closed: any shortfall is a remainder the engine cancelled.
      message: fillTitle({ order, typeLabel: type, sideLabel: side, closed: true }),
      description: describeFill({
        order,
        baseTicker: order.market.baseAsset.ticker,
        quoteTicker: order.market.quoteAsset.ticker,
        closed: true,
      }),
      type: "Information",
      href: historyLink(HISTORY_TAB.orders),
    };
  },
  transferToTradingAccount: (tx: Transaction): NotificationPayload => {
    return {
      category: "General",
      message: `${tx.amount} ${tx.asset.ticker} Transfer 🎉`,
      description: `Your transfer of ${tx.amount} ${tx.asset.ticker} from your funding account to your trading account has been successfully processed.`,
      type: "Success",
      href: historyLink(HISTORY_TAB.deposits),
    };
  },
  transferToFundingAccount: (tx: Transaction): NotificationPayload => {
    return {
      category: "General",
      message: `${tx.amount} ${tx.asset.ticker} Transfer 🎉`,
      description: `Your transfer of ${tx.amount} ${tx.asset.ticker} from your trading account to your funding account has been successfully processed.`,
      type: "Success",
      href: historyLink(HISTORY_TAB.withdrawals),
    };
  },
  newTradingAccount: (): NotificationPayload => {
    return {
      category: "General",
      message: `New Trading Account Created 🎉`,
      description: `Your new trading account have been successfully created. Transfer funds from your funding account to your trading account to start trading.`,
      type: "Success",
      href: transferLink("to-trading"),
    };
  },
};
