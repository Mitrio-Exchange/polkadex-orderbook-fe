import { classifyTradingAccounts, type LocalPair } from "@/lib/account/tradingAccounts";
import { sameAddress } from "@/lib/account/sameAddress";

/**
 * Where setup starts once a wallet account is chosen (story A3, review
 * 2026-11-18 section 2.2 stuck point 2).
 *
 * "review": the one setup screen. A first visit has no key to choose, so the
 * old "trading account" step had nothing to offer and a word no beginner knows.
 * "choose": the existing key chooser, kept for a key that can trade here or one
 * set up in another browser, and whenever the chain's key list is not known
 * (an unread list is not an empty one).
 * "wait": the provider has not yet selected the chosen wallet, so the key list
 * it gives is still another wallet's (or none). Decide on a later render.
 */
export type SetupEntry = "review" | "choose" | "wait";

export const setupEntry = (input: {
  chosen: string;
  selected: string | null | undefined;
  known: boolean;
  registered: (string | null | undefined)[] | null | undefined;
  localPairs: LocalPair[] | null | undefined;
}): SetupEntry => {
  if (!sameAddress(input.chosen, input.selected)) return "wait";
  if (!input.known) return "choose";
  const entries = classifyTradingAccounts({ registered: input.registered, localPairs: input.localPairs });
  return entries.some((e) => e.state === "usable" || e.state === "elsewhere") ? "choose" : "review";
};
