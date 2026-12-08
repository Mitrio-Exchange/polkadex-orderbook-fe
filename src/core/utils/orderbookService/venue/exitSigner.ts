import type { Signer } from "@polkadot/types/types";
import { BRAND } from "@/config/brand";
import { sameAccount } from "@/venue/codec";

type Extension = { enable: (name: string) => Promise<{
  accounts: { get: () => Promise<{ address: string }[]> }; signer: Signer;
}> };
const providers = () => (window as Window & { injectedWeb3?: Record<string, Extension> }).injectedWeb3 ?? {};
export const exitWallets = () => Object.keys(providers()).filter(name => typeof providers()[name]?.enable === "function");

export async function exitSigner(source: string, account: string): Promise<Signer> {
  const wallets = providers();
  if (!Object.prototype.hasOwnProperty.call(wallets, source)) throw Error("Wallet unavailable");
  const extension = await wallets[source].enable(BRAND.name);
  const ownsAccount = (await extension.accounts.get()).some(({ address }) => {
    try { return sameAccount(address, account); }
    catch { return false; } // One wallet may list several address families.
  });
  if (!ownsAccount || typeof extension.signer?.signPayload !== "function")
    throw Error("Wallet cannot sign for the selected address");
  return extension.signer;
}
