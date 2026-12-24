/** Decision W1 (#99). Download sites only; mobile app links need deployment qualification. */
export const WALLET_DOWNLOADS = {
  nova: "https://novawallet.io/",
  talisman: "https://talisman.xyz/",
  subwallet: "https://www.subwallet.app/",
  polkadotJs: "https://polkadot.js.org/extension/",
} as const;

/** The products' own names, never translated. */
export const WALLET_NAMES = { nova: "Nova Wallet", talisman: "Talisman", subwallet: "SubWallet", polkadotJs: "Polkadot.js" } as const;
