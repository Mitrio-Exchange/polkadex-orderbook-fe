import { useState, useCallback, useEffect, useMemo } from "react";
import { createPublicClient, formatUnits, isAddress } from "viem";
import { sepolia } from "viem/chains";

import { rpcTransport } from "./rpcTransport";

import { BRIDGE_CHAINS } from "@/config/bridge";
import type { EvmChainConfig } from "@/config/bridge";

const defaultEvmChain = BRIDGE_CHAINS.sepolia as EvmChainConfig;

const ERC20_ABI = [
  {
    inputs: [{ name: "owner", type: "address" }],
    name: "balanceOf",
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

export type EvmTokenSpec = {
  ticker: string;
  tokenAddress: `0x${string}`;
  decimals: number;
};

/**
 * Fetches ERC-20 balances for all given EVM tokens in parallel.
 * WETH (native ETH on bridge) is intentionally excluded - pass only ERC-20 tokens.
 */
export function useAllEvmTokenBalances(
  address?: string,
  tokens?: EvmTokenSpec[],
  options?: { rpcUrl?: string }
) {
  const rpcUrl = options?.rpcUrl ?? defaultEvmChain.rpcUrl;
  const [revision, setRevision] = useState(0);
  const refetch = useCallback(() => setRevision(n => n + 1), []);
  const scope = JSON.stringify([address, rpcUrl, tokens, revision]);

  const publicClient = useMemo(
    () =>
      createPublicClient({ chain: sepolia, transport: rpcTransport(rpcUrl) }),
    [rpcUrl]
  );

  const [loaded, setLoaded] = useState<{ scope: string; balances: Map<string, number> }>();
  const owner = address && isAddress(address) ? address : undefined;

  useEffect(() => {
    if (!owner || !tokens?.length) {
      setLoaded(undefined);
      return;
    }

    let cancelled = false;
    const balances = new Map<string, number>();
    void Promise.all(tokens.map(async ({ ticker, tokenAddress, decimals }) => {
      try {
        const raw = await publicClient.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: "balanceOf",
          args: [owner],
        });
        balances.set(ticker, Number(formatUnits(raw, decimals)));
      } catch {
        // Only a successful read can establish an empty wallet.
      }
    })).then(() => {
      if (!cancelled) setLoaded({ scope, balances });
    });
    return () => { cancelled = true; };
    // The scope includes the full token specs, even for inline arrays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, publicClient, scope]);

  const current = loaded?.scope === scope;
  return {
    balances: current ? loaded.balances : new Map<string, number>(),
    isLoading: !!owner && !!tokens?.length && !current,
    refetch,
  };
}
