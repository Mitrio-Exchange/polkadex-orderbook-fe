import { MARKET_SWITCH } from "@/copy/marketSwitch";

/**
 * What the trading bar's market switcher offers (review 2026-11-18, 3.1 C4).
 *
 * It offered one option, the current market, so it could not switch anything:
 * a control that does nothing (learnings 5.8a). It now lists the venue's
 * markets from the same list the Markets page reads.
 *
 * When that list is not there (loading, failed, or empty) the current market
 * stays as the only option and `note` says why. Never an empty select: an
 * empty control reads as "you are on no market", which is false.
 *
 * Import-free apart from the copy deck.
 */
export type MarketOption = { value: string; label: string };
export type MarketOptions = { value: string; options: MarketOption[]; note: string | null };

type MarketLike = { id?: string | null; name?: string | null } | null | undefined;

export const marketOptions = ({
  list,
  current,
  id,
  loading,
  failed,
}: {
  list: readonly MarketLike[] | null | undefined;
  current: MarketLike;
  id: string;
  loading: boolean;
  failed: boolean;
}): MarketOptions => {
  const value = current?.id || id;
  const here: MarketOption = { value, label: current?.name || id };
  const listed: MarketOption[] = (list ?? [])
    .filter((m): m is { id: string; name?: string | null } => !!m?.id)
    .map((m) => ({ value: m.id, label: m.name || m.id }));

  // With nothing listed, failure is checked before emptiness: a failed read
  // looks like an empty list (rule 3). A list that is there, even one kept from
  // before a failed refresh, is still a list of real markets, so it is offered.
  if (listed.length === 0) {
    return { value, options: [here], note: failed ? MARKET_SWITCH.failed : loading ? MARKET_SWITCH.loading : MARKET_SWITCH.none };
  }

  const options = listed.some((o) => o.value === value) ? listed : [here, ...listed];
  return { value, options, note: options.length > 1 ? null : MARKET_SWITCH.none };
};
