/**
 * What to show for each wallet in the connect list, and whether it can be used.
 *
 * TWO THINGS THIS EXISTS TO FIX
 *
 * 1. THE LIST SHOWED RAW IDS. "polkadot-js" and "metamask-polkadot-snap",
 *    CSS-capitalised. A person looking for the wallet they installed sees a
 *    slug, and `metamask-polkadot-snap` in particular does not obviously mean
 *    "MetaMask".
 *
 * 2. METAMASK APPEARED WITHOUT THE SNAP THAT MAKES IT WORK. The provider marks
 *    `metamask-polkadot-snap` installed whenever MetaMask exists at all -
 *    `polkadexSnapAvailable()` only checks `hasMetaMask()` and that
 *    `wallet_getSnaps` responds, which it does whether or not the Polkadex snap
 *    is among them. Selecting it then took the provider's `!exists` branch: no
 *    enable call, no accounts, no error. The user landed on "Choose account"
 *    with an empty list and nothing to explain it.
 *
 * The usability test is the one the provider itself applies a moment later: is
 * this id actually a key of `window.injectedWeb3`? Asking it here means the
 * answer can be shown instead of silently swallowed.
 */

import { CHAIN } from "@/config/brand";


export type ListedExtension = {
  id: string;
  title: string;
  usable: boolean;
  /** Why not, when it is not. Shown to the user, so it must be actionable. */
  reason?: string;
};

/**
 * Deliberately a local map rather than an import from
 * `@polkadot-cloud/assets/extensions`.
 *
 * That package is a dependency of `@aksumite/react-providers`, not of MM.
 * Importing it here would work only because of hoisting, and would break the
 * day the provider changed its dependency. A handful of display strings is not
 * worth a phantom dependency.
 */
const TITLES: Record<string, string> = {
  "polkadot-js": "Polkadot.js",
  talisman: "Talisman",
  "subwallet-js": "SubWallet",
  novawallet: "Nova Wallet",
  polkagate: "PolkaGate",
  enkrypt: "Enkrypt",
  "fearless-wallet": "Fearless Wallet",
  "metamask-polkadot-snap": "MetaMask",
};

/** Fall back to something readable rather than showing a slug. */
export const extensionTitle = (id: string): string =>
  TITLES[id] ??
  id
    .split(/[-_]/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

export const listExtensions = (
  status: Record<string, string> | null | undefined,
  injected: Record<string, unknown> | null | undefined
): ListedExtension[] =>
  Object.keys(status ?? {}).map((id) => {
    const title = extensionTitle(id);

    // The provider's own precondition for connecting. Without a key in
    // injectedWeb3 there is no `enable` to call, and proceeding produces an
    // empty account list with no explanation.
    if (injected && id in injected) return { id, title, usable: true };

    if (id === "metamask-polkadot-snap") {
      return {
        id,
        title,
        usable: false,
        // Names the missing piece. "Unavailable" would send someone off to
        // reinstall MetaMask, which is not the problem.
        //
        // THE SNAP NAME IS A THIRD-PARTY ARTIFACT AND DOES NOT FOLLOW OUR
        // RENAME. It is ChainSafe's "MetaMask Polkadot Snap", listed at
        // snaps.metamask.io/snap/npm/chainsafe/polkadot-snap - the same thing
        // the wire id `metamask-polkadot-snap` names. The chain rename briefly
        // turned this into "Needs the Aksum Network snap", which sends someone
        // searching MetaMask's directory for a snap that does not exist under
        // any name. Same class as the POLKADEX_* env keys: not ours to rename.
        reason: "Needs the MetaMask Polkadot Snap installed.",
      };
    }

    return {
      id,
      title,
      usable: false,
      reason: "Detected but not responding. Open the extension, then reload.",
    };
  });
