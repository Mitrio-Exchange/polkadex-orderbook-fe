import { useHref } from "react-router-dom";
import { TRADE } from "./wallet";

export function useWalletMarketHref(market: string) {
  const route = useHref(TRADE.buy(market));
  const url = new URL(route, window.location.href);
  // Hash hosting needs the release directory, but its outer query is unrelated to the market.
  return url.origin + url.pathname + (url.hash || url.search);
}
