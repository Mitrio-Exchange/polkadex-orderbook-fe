import { scopedKey } from "@/config/activeNetwork";
import { UserAddressTuple } from "@orderbook/core/providers/user/profile/types";
import {
  ACTIVE_ACCOUNT_KEY,
  AVATAR_KEY,
  FAVORITE_MARKET_KEY,
} from "@orderbook/core/providers/user/profile/constants";
import { isValidAddress } from "@orderbook/core/helpers";
import { parseFavourites } from "@/lib/markets/favourites";

export const setLastUsedAccount = (account: UserAddressTuple) => {
  localStorage.setItem(scopedKey(ACTIVE_ACCOUNT_KEY), JSON.stringify(account));
};

export const getLastUsedAccount = (): UserAddressTuple | null => {
  /*
    Same defect as getFavoriteMarkets below, in the function above it, and it
    survived that fix: a bare JSON.parse, run from the profile provider's mount
    effect. Corrupt storage threw and the app did not render; valid JSON of the
    wrong shape (`null`, a string) threw a TypeError on `.tradeAddress`. A
    remembered account is a convenience - losing it costs one reconnect.
  */
  const raw = localStorage.getItem(scopedKey(ACTIVE_ACCOUNT_KEY));
  if (!raw) return null;
  let accounts: Partial<Record<keyof UserAddressTuple, unknown>>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    accounts = parsed as typeof accounts;
  } catch {
    return null;
  }
  const valid = (v: unknown): string =>
    typeof v === "string" && isValidAddress(v) ? v : "";
  return {
    tradeAddress: valid(accounts.tradeAddress),
    mainAddress: valid(accounts.mainAddress),
  };
};

export const setFavoriteMarkets = (markets: string[]) => {
  localStorage.setItem(scopedKey(FAVORITE_MARKET_KEY), JSON.stringify(markets));
};

export const getFavoriteMarkets = (): string[] => {
  /*
    THIS RAN A BARE JSON.parse AND IT RUNS INSIDE THE PROFILE PROVIDER, near the
    root of the tree. A corrupt value - a tab closed mid-write is enough - threw
    a SyntaxError during init, nothing caught it, and the app did not render.
    The bad value then sits in the user's own browser with no screen left to
    clear it from.

    Valid JSON of the wrong shape was the quieter half: JSON.parse('"PDEX-2"')
    is a string, `"PDEX-2".includes("PDEX")` is true, so it passed as a list and
    marked the wrong markets - and the toggle then spread it into one entry per
    character and wrote that back.

    parseFavourites returns [] for both. Losing your stars costs one click;
    losing the app costs the session.
  */
  return parseFavourites(localStorage.getItem(scopedKey(FAVORITE_MARKET_KEY)));
};

export const setAvatar = (avatar: string) => {
  localStorage.setItem(scopedKey(AVATAR_KEY), avatar);
};

export const getAvatar = () => {
  return localStorage.getItem(scopedKey(AVATAR_KEY));
};
