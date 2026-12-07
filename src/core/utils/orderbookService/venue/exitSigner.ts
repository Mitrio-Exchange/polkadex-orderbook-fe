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
  if (!(await extension.accounts.get()).some(row => sameAccount(row.address, account)) || !extension.signer?.signPayload)
    throw Error("Wallet cannot sign for the selected address");
  return extension.signer;
}
