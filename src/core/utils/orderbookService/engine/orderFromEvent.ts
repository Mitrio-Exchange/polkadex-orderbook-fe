import type { MarketBase, Order } from "./../types";
import { parseOrderEvent } from "./orderEventPayload";
import { placeholderMarket } from "../../../helpers/placeholderMarket";

/**
 * One Order stream message -> one Order, or null when the message is not an
 * order event in any shape this app knows.
 *
 * WHY THIS IS ITS OWN MODULE. It used to be an inline `map` inside
 * subscribeOrders, which read the LONG field names - status, filled_quantity,
 * side, pair.base.asset - from a payload the engine serialises with
 * ABBREVIATED ones: st, fq, s, ot, m, u (OrderEvent in Orderbook-Backend
 * engine/src/appsync_client.rs). Every field that matters arrived undefined.
 * `id` happens to be the same key in both shapes, so the order was found, and
 * then undefined status fell into the provider's not-OPEN branch: a new resting
 * order was never added to Open Orders live (and was removed if a refetch had
 * already added it), and no fill, partial-fill or cancel notice ever fired. Nothing caught it because the mapper could only be
 * tested by standing up a websocket. Now it is a function of a string.
 *
 * parseOrderEvent (ported from OFE with its tests) accepts both shapes, because
 * the engine has switched once already (UX learnings 7.2b).
 */
export const orderFromEvent = (
  rawJson: string,
  markets: readonly MarketBase[]
): Order | null => {
  let decoded: unknown;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const item = parseOrderEvent(decoded);
  if (!item) return null;

  const market = markets.find((m) => m.id === item.marketId);
  return {
    tradeAddress: item.user,
    // A structurally complete placeholder rather than `{}`, which threw on the
    // first `market.baseAsset.ticker` read (learnings 1.7).
    market: market || (placeholderMarket(item.marketId) as unknown as MarketBase),
    orderId: item.orderId,
    price: item.price,
    averagePrice: item.averagePrice,
    type: item.type,
    status: item.status,
    isReverted: false,
    fee: item.fee,
    timestamp: new Date(item.timestamp),
    side: item.side,
    filledQuantity: item.filledQuantity,
    quantity: item.quantity,
  };
};
