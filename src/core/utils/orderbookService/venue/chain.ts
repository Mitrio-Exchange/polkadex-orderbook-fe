// Reads from the chain the venue settles on: an asset's metadata (pallet_assets Metadata), who a
// trading key belongs to and which keys an account has (the settlement pallet's ProxyOwner and
// Accounts), and what an account holds on chain. Writes are the funds step's.
import { ApiPromise, WsProvider } from "@polkadot/api";
import { base58Decode, checkAddressChecksum, decodeAddress, encodeAddress } from "@polkadot/util-crypto";

import { VenueError } from "@/venue/errors";

import type { Asset } from "../types";
import { unitsText } from "./units";

// The calls this module makes, so a test can stand in for a node.
export type ChainReader = {
  assetMeta: (id: bigint) => Promise<{ symbol: string; name: string; decimals: number } | null>;
  ownerOf: (proxy: string) => Promise<string | null>;
  proxiesOf: (main: string) => Promise<string[]>;
  holdings: (main: string, assets: Asset[]) => Promise<Map<string, number>>;
};

// polkadot.js names a pallet's storage in lower camel case: VenueSettlement is api.query.venueSettlement.
export const palletKey = (pallet: string): string => pallet.charAt(0).toLowerCase() + pallet.slice(1);

// An address in the SS58 format another was written in, so the app's string comparisons hold.
export const inFormatOf = (asked: string, address: string): string => {
  let prefix = 42;
  try {
    prefix = checkAddressChecksum(base58Decode(asked))[3];
  } catch (error) {
    if (!/^0x/.test(asked)) throw error;
  }
  return encodeAddress(decodeAddress(address), prefix);
};

const timed = <T>(read: Promise<T>, what: string, ms = 20_000): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    const message = `the venue chain did not answer ${what}`;
    timer = setTimeout(() => reject(new VenueError({ kind: "network", message })), ms);
  });
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
};

type Json = Record<string, unknown> | null;

// One connection, made on first use (VENUE_RPC_URL); every read waits for it, for at most 20 s.
export const chainReader = (rpcUrl: string, pallet: string): ChainReader => {
  let connecting: Promise<ApiPromise> | null = null;
  const api = () => (connecting ??= ApiPromise.create({ provider: new WsProvider(rpcUrl), noInitWarn: true }));
  const storage = async (name: string, ...keys: unknown[]): Promise<Json> => {
    const chain = await api();
    const entry = chain.query[palletKey(pallet)]?.[name];
    if (!entry) throw new VenueError({ kind: "config", message: `the chain has no ${pallet}.${name}: check VENUE_PALLET` });
    return (await entry(...keys)).toJSON() as Json;
  };

  return {
    assetMeta: (id) =>
      timed(
        api().then(async (chain) => {
          const meta = await chain.query.assets.metadata(id);
          const symbol = meta.symbol.toUtf8();
          return symbol ? { symbol, name: meta.name.toUtf8() || symbol, decimals: meta.decimals.toNumber() } : null;
        }),
        `for asset ${id}`
      ),
    ownerOf: async (proxy) => {
      const record = await timed(storage("proxyOwner", proxy), "for a trading key's account");
      return record && typeof record.main === "string" ? inFormatOf(proxy, record.main) : null;
    },
    proxiesOf: async (main) => {
      const info = await timed(storage("accounts", main), "for an account's trading keys");
      const proxies = Array.isArray(info?.proxies) ? (info.proxies as string[]) : [];
      return proxies.map((proxy) => inFormatOf(main, proxy));
    },
    // What leaves freely: native free less frozen, and each asset's balance.
    holdings: (main, assets) =>
      timed(
        api().then(async (chain) => {
          const held = new Map<string, number>();
          for (const asset of assets) {
            let units: bigint;
            if (asset.id === "native") {
              const { data } = await chain.query.system.account(main);
              const free = data.free.toBigInt();
              const frozen = data.frozen.toBigInt();
              units = free > frozen ? free - frozen : 0n;
            } else {
              const account = await chain.query.assets.account(BigInt(asset.id.slice("local:".length)), main);
              units = account.isSome ? account.unwrap().balance.toBigInt() : 0n;
            }
            held.set(asset.id, Number(unitsText(units, asset.decimal)));
          }
          return held;
        }),
        "for an account's balances"
      ),
  };
};
