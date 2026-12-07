import { useState, useEffect } from "react";

import { getSubstrateApi } from "./substrateApiSingleton";

import { BRIDGE_CHAINS } from "@/config/bridge";
import type { SubstrateChainConfig } from "@/config/bridge";

const defaultSubstrateChain = BRIDGE_CHAINS.polkadex as SubstrateChainConfig;

interface UseSubstrateNativeBalanceOptions {
  wsUrl?: string;
  decimals?: number;
}

/*
 * This file used to carry its own copy of the per-URL connection pool - the same
 * Map/Set/queue code as substrateApiSingleton.ts, with the variables renamed.
 * A third copy lived in useSubstrateWethBalance.ts (now deleted, nothing
 * imported it).
 *
 * Separate module-level Maps are separate pools, so the "singleton" was opening
 * one WsProvider socket per copy against the same node. Sharing the real
 * singleton means one socket per URL for the whole app, which matters when the
 * chain RPC is the flaky dependency - and it has been.
 */

export function useSubstrateNativeBalance(
  address?: string,
  options?: UseSubstrateNativeBalanceOptions
) {
  const wsUrl = options?.wsUrl ?? defaultSubstrateChain.wsUrl;
  const decimals =
    options?.decimals ?? defaultSubstrateChain.nativeCurrency.decimals;
  const [read, setRead] = useState<{
    address: string;
    wsUrl: string;
    decimals: number;
    balance: number | null;
  } | null>(null);

  useEffect(() => {
    setRead(null);
    if (!address) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const record = (balance: number | null) => {
      if (active) setRead({ address, wsUrl, decimals, balance });
    };

    async function subscribe(owner: string) {
      try {
        const api = await getSubstrateApi(wsUrl);
        if (!active) return;
        const stop = await api.query.system.account(owner, (result: { toJSON(): unknown }) => {
          const data = result.toJSON() as { data?: { free?: unknown } } | null;
          const free = data?.data?.free;
          // The codec emits JSON numbers or decimal/hex strings. Missing or
          // malformed data cannot tell us whether this wallet can pay a fee.
          const valid = typeof free === "number"
            ? Number.isSafeInteger(free) && free >= 0
            : typeof free === "string" && /^(?:[0-9]+|0x[0-9a-f]+)$/i.test(free);
          const balance = valid ? Number(free) / 10 ** decimals : NaN;
          record(Number.isFinite(balance) ? balance : null);
        }) as unknown as () => void;
        if (active) unsubscribe = stop;
        else stop();
      } catch {
        record(null);
      }
    }

    void subscribe(address);
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [address, wsUrl, decimals]);

  const current = read && read.address === address && read.wsUrl === wsUrl && read.decimals === decimals;
  return { balance: current ? read.balance : null, isLoading: !!address && !current };
}
