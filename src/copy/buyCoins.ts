import { TERMS } from "./terms";

export const BUY_COINS = {
  title: "Buy coins",
  subtitle: "Choose the coin to buy and the coin to spend.",
  next: "Next, choose an amount and review the trade.",
  confirm: "No funds move until you confirm a trade.",
  funds: "Buying here uses coins you have added for trading.",
  network: "Need coins from another network? Add them first, then return to buy.",
  add: TERMS.addFunds,
  browse: "Browse markets",
  search: "Search coins",
  placeholder: "Coin to buy or spend",
  buy: (coin: string) => `Buy ${coin}`,
  spend: (coin: string) => `With ${coin}`,
  loading: "Loading coins...",
  failed: "We could not load coins. Check your connection, then reload this page.",
  empty: "There are no coins to buy here yet.",
  noMatch: "No coins match your search.",
  clear: "Clear search",
} as const;
