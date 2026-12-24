import { expect, it } from "vitest";
import { WALLET_DOWNLOADS } from "./walletDownloads";
it("uses the wallets' official HTTPS download sites", () => {
  expect(WALLET_DOWNLOADS).toEqual({
    nova: "https://novawallet.io/",
    talisman: "https://talisman.xyz/",
    subwallet: "https://www.subwallet.app/",
    polkadotJs: "https://polkadot.js.org/extension/",
  });
});
