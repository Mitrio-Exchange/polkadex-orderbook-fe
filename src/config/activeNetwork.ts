// Also imported by Vite's HTML branding plugin before browser defines are available.
import { POLKADEX_CHAIN } from "./envKeys";

const config = typeof __MM_RUNTIME_CONFIG__ === "undefined" ? {} : __MM_RUNTIME_CONFIG__;
export const activeNetwork = {
  network: config.NETWORK ?? "testnet",
  chainName: config.CHAIN_NAME ?? POLKADEX_CHAIN.name,
  ss58: Number(config.CHAIN_SS58 ?? POLKADEX_CHAIN.ss58),
  genesisHash: (config.VENUE_GENESIS_HASH ?? "").trim().toLowerCase(),
  venueId: (config.VENUE_ID ?? "").trim(),
  // The testnet bridge's PDEX and the development venue's Unit are distinct assets.
  bridgeSymbol: config.NETWORK === "mainnet" ? config.VENUE_NATIVE_SYMBOL : POLKADEX_CHAIN.symbol,
};

export const scopedKey = (key: string) =>
  `${key}:${activeNetwork.genesisHash}:${activeNetwork.venueId}`;
