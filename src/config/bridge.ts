import type { Chain } from "viem";
import { mainnet, sepolia } from "viem/chains";
import { CHAIN } from "@/config/brand";
import { activeNetwork } from "./activeNetwork";
import { ETHEREUM_HOST, ETHEREUM_USDT, STATE_MACHINE, TEST_USDT_CONTRACT } from "./bridgeAddresses";

// The build gives a setting that is not set as an empty text, so each default below follows "||".
const onMainnet = activeNetwork.network === "mainnet";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface EvmChainConfig {
  id: string;
  name: string;
  type: "EVM";
  logo: string;
  chainId: number;
  stateMachineId: string;
  rpcUrl: string;
  ismpHost: `0x${string}`;
  consensusStateId: string;
  nativeCurrency: { symbol: string; decimals: number };
}

export interface SubstrateChainConfig {
  id: string;
  name: string;
  type: "Substrate";
  logo: string;
  stateMachineId: string;
  wsUrl: string;
  consensusStateId: string;
  hasher: "Keccak" | "Blake2";
  nativeCurrency: { symbol: string; decimals: number };
}

export type BridgeChainConfig = EvmChainConfig | SubstrateChainConfig;

export interface BridgeTokenConfig {
  id: string;
  name: string;
  ticker: string;
  decimals: number;
  logo: string;
  chains: Record<
    string,
    { address?: `0x${string}`; assetId?: string; hftAddress?: `0x${string}` }
  >;
}

export interface BridgeRouteConfig {
  id: string;
  sourceChainId: string;
  destinationChainId: string;
  supportedTokenIds: string[];
  indexerUrl: string;
}

// ─── Chain definitions ────────────────────────────────────────────────────────

export const BRIDGE_CHAINS: Record<string, BridgeChainConfig> = {
  sepolia: {
    id: "sepolia",
    name: "Sepolia Testnet",
    type: "EVM",
    logo: "Ethereum",
    chainId: 11155111,
    stateMachineId: "EVM-11155111",
    rpcUrl:
      import.meta.env.VITE_BRIDGE_SEPOLIA_RPC_URL ||
      // Public endpoints without a key, as in .env.example. This file ships to every browser.
      "https://ethereum-sepolia-rpc.publicnode.com,https://rpc.sepolia.org",
    ismpHost: (import.meta.env.VITE_BRIDGE_ISMP_HOST ||
      "0x9AA003594d59C62EE17A73A569Fd7B1DbdBd71E1") as `0x${string}`,
    consensusStateId: "ETH0",
    nativeCurrency: { symbol: "ETH", decimals: 18 },
  } satisfies EvmChainConfig,

  // Ethereum itself, for a mainnet build (#414). Its endpoints have no default.
  ethereum: {
    id: "ethereum",
    name: "Ethereum",
    type: "EVM",
    logo: "Ethereum",
    chainId: 1,
    stateMachineId: "EVM-1",
    rpcUrl: import.meta.env.VITE_BRIDGE_ETHEREUM_RPC_URL || "",
    ismpHost: ETHEREUM_HOST,
    consensusStateId: "ETH0",
    nativeCurrency: { symbol: "ETH", decimals: 18 },
  } satisfies EvmChainConfig,

  polkadex: {
    id: "polkadex",
    /*
      DISPLAY ONLY - rendered in ChainBox and the gas note. The id below, the
      state machine, the consensus id and the RPC host are all wire values and
      do not move until the runtime and DNS do.
    */
    name: onMainnet ? CHAIN.name : `${CHAIN.name} Testnet`,
    type: "Substrate",
    logo: "Polkadex", // asset key, not a label - see the logo map
    stateMachineId:
      import.meta.env.VITE_POLKADEX_STATE_MACHINE || STATE_MACHINE,
    wsUrl:
      import.meta.env.VITE_BRIDGE_DESTINATION_RPC_URL ||
      (onMainnet ? "" : "wss://polkadex-testnet.polkadex.ee"),
    consensusStateId: "PDEX",
    hasher: "Keccak",
    nativeCurrency: { symbol: "PDEX", decimals: 12 },
  } satisfies SubstrateChainConfig,
};

/** The network on the other side. One build has one: Ethereum on mainnet, its test network otherwise. */
export const EVM_NETWORK = (onMainnet ? BRIDGE_CHAINS.ethereum : BRIDGE_CHAINS.sepolia) as EvmChainConfig;
export const EVM_CHAIN: Chain = onMainnet ? mainnet : sepolia;

// ─── Token definitions ────────────────────────────────────────────────────────
// Single source of truth for all Sepolia to Polkadex bridgeable tokens.
// When the backend API is ready, replace this array with the API response -
// the shape of each entry must match BridgeTokenConfig.
export const SEPOLIA_PDEX_TOKENS: BridgeTokenConfig[] = [
  {
    id: "weth",
    name: "Wrapped Ether",
    ticker: "WETH",
    decimals: 18,
    logo: "weth",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_WETH_ADDRESS ||
          "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_WETH_HFT_ADDRESS ||
          "0x4BF5DfE56ec0BF9023fE48E0fE79B457234F19eb") as `0x${string}`,
      },
      polkadex: { assetId: "3" },
    },
  },
  {
    id: "usdc",
    name: "USD Coin",
    ticker: "USDC",
    decimals: 6,
    logo: "USDC",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_USDC_ADDRESS ||
          "0xb177b85d589B806E9e82C02e5b92180a4B4d90bb") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_USDC_HFT_ADDRESS ||
          "0x0b99D76bAcECC206f73f0dF248F8f2e81a7Aa017") as `0x${string}`,
      },
    },
  },
  {
    id: "usdt",
    name: "Tether USD",
    ticker: "USDT",
    decimals: 6,
    logo: "USDT",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_USDT_ADDRESS ||
          "0xEfEad3Fd6e56a1721789EeF2f23865D137f4AE69") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_USDT_HFT_ADDRESS ||
          TEST_USDT_CONTRACT) as `0x${string}`,
      },
      ethereum: {
        address: ETHEREUM_USDT,
        // No default. Without it the mainnet bridge is closed.
        hftAddress: (import.meta.env.VITE_BRIDGE_ETHEREUM_USDT_CONTRACT || undefined) as `0x${string}` | undefined,
      },
      // The test contract above and this number are registered with each other on this chain (#418).
      polkadex: { assetId: "777001" },
    },
  },
  {
    id: "wbtc",
    name: "Wrapped Bitcoin",
    ticker: "WBTC",
    decimals: 8,
    logo: "UNKN",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_WBTC_ADDRESS ||
          "0xf32CCA1B10C65553690F9F72Afe8df13CC33A406") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_WBTC_HFT_ADDRESS ||
          "0x2285620Bc2d9324d452CF8d116be3027a13E26ac") as `0x${string}`,
      },
    },
  },
  {
    id: "link",
    name: "Chainlink",
    ticker: "LINK",
    decimals: 18,
    logo: "UNKN",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_LINK_ADDRESS ||
          "0xEfa898bCb94Cc119F4687F47dc77E68f5F097197") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_LINK_HFT_ADDRESS ||
          "0x43FA2a713549AC3Fe514B4A31567a0Ffe3804c91") as `0x${string}`,
      },
    },
  },
  {
    id: "uni",
    name: "Uniswap",
    ticker: "UNI",
    decimals: 18,
    logo: "UNKN",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_UNI_ADDRESS ||
          "0x491497cf6ec0D498A0586Af9679F0F5dA94e4e24") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_UNI_HFT_ADDRESS ||
          "0x9D158F213F5FC1c38B1BcD56896BC248157A6366") as `0x${string}`,
      },
    },
  },
  {
    id: "aave",
    name: "Aave",
    ticker: "AAVE",
    decimals: 18,
    logo: "UNKN",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_AAVE_ADDRESS ||
          "0x8D7392d6e955a87B41383037826157011700B2c8") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_AAVE_HFT_ADDRESS ||
          "0x6d0B51A4C14a9E25bfb4B5aa241c1e126c36eb00") as `0x${string}`,
      },
    },
  },
  {
    id: "wsteth",
    name: "Wrapped Staked Ether",
    ticker: "wstETH",
    decimals: 18,
    logo: "UNKN",
    chains: {
      sepolia: {
        address: (import.meta.env.VITE_BRIDGE_WSTETH_ADDRESS ||
          "0xcF47f5C69aE7bEee74C12d37fe5842dA64e4f9aa") as `0x${string}`,
        hftAddress: (import.meta.env.VITE_BRIDGE_WSTETH_HFT_ADDRESS ||
          "0x903C2Be4599bc114913d66496B8402307BE23369") as `0x${string}`,
      },
    },
  },
];

// Derived lookup map - used by bridge functions that need to look up a token by id.
// Do not modify this directly; add tokens to SEPOLIA_PDEX_TOKENS above.
export const BRIDGE_TOKENS: Record<string, BridgeTokenConfig> = Object.fromEntries(
  SEPOLIA_PDEX_TOKENS.map((t) => [t.id, t]),
);

/**
 * What a relayer takes from a transfer, in both directions, in the smallest unit of the coin:
 * nothing (#91, #413). The screen and the transaction read it here. The type allows only zero:
 * another fee is a decision first.
 */
export const RELAYER_FEE: 0n = 0n;

/** Whether this build knows the contract to send USDT through. */
export const bridgeContractSet = !!BRIDGE_TOKENS.usdt.chains[EVM_NETWORK.id]?.hftAddress;

// ─── Route definitions ────────────────────────────────────────────────────────

export const BRIDGE_ROUTES: BridgeRouteConfig[] = [
  {
    id: "sepolia-polkadex",
    sourceChainId: "sepolia",
    destinationChainId: "polkadex",
    // Only USDT. This chain has no contract registered for the other coins, so they could not arrive (#418).
    supportedTokenIds: ["usdt"],
    indexerUrl:
      import.meta.env.VITE_BRIDGE_INDEXER_URL ||
      "https://hyperbridge-paseo-rpc.blockops.network",
  },
  // USDT only (#91). There is no indexer setting for it yet, and nothing reads one.
  { id: "ethereum-polkadex", sourceChainId: "ethereum", destinationChainId: "polkadex", supportedTokenIds: ["usdt"], indexerUrl: "" },
];

// ─── Helper functions ─────────────────────────────────────────────────────────

export function getBridgeChain(id: string): BridgeChainConfig {
  const chain = BRIDGE_CHAINS[id];
  if (!chain) throw new Error(`Unknown bridge chain: "${id}"`);
  return chain;
}

export function getBridgeToken(id: string): BridgeTokenConfig {
  const token = BRIDGE_TOKENS[id];
  if (!token) throw new Error(`Unknown bridge token: "${id}"`);
  return token;
}

export function getRouteSupportedTokens(
  sourceChainId: string,
  destinationChainId: string,
): BridgeTokenConfig[] {
  const route = BRIDGE_ROUTES.find(
    (r) =>
      r.sourceChainId === sourceChainId &&
      r.destinationChainId === destinationChainId,
  );
  if (!route) return [];
  return route.supportedTokenIds.map((id) => BRIDGE_TOKENS[id]).filter(Boolean);
}

// The one network a wallet can use for the bridge in this build - consumed by wagmi config
export const SUPPORTED_EVM_CHAIN_IDS: number[] = [EVM_NETWORK.chainId];
