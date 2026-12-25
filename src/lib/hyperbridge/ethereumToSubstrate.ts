import {
  WrappedHyperFungibleTokenABI,
} from "@hyperbridge/sdk";
import type { HexString } from "@polkadot/util/types";
import { u8aToHex } from "@polkadot/util";
import { decodeAddress } from "@polkadot/keyring";
import { sepolia } from "viem/chains";
import {
  createPublicClient,
  getContract,
  parseEventLogs,
  toHex,
  type Address,
  type WalletClient,
} from "viem";

import { bridgeUnits } from "@/lib/bridge/units";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { BRIDGE_CHAINS, RELAYER_FEE } from "@/config/bridge";
import type {
  BridgeTokenConfig,
  EvmChainConfig,
  SubstrateChainConfig,
} from "@/config/bridge";
import { checkAgreedTerms } from "./agreedTerms";
import { allowAmount } from "./approval";
import { rpcTransport, saidNo } from "./rpcTransport";
import HOST_MODULE from "./abis/ethSepoliaHostModule";

const _substrateChain = BRIDGE_CHAINS.polkadex as SubstrateChainConfig;
const _evmChain = BRIDGE_CHAINS.sepolia as EvmChainConfig;

function createHelpers(
  hftAddress: Address,
  walletClient: WalletClient,
) {
  const publicClient = createPublicClient({
    chain: sepolia,
    transport: rpcTransport(_evmChain.rpcUrl),
  });

  const wrappedHft = getContract({
    abi: WrappedHyperFungibleTokenABI,
    address: hftAddress,
    client: { public: publicClient, wallet: walletClient },
  });

  return { publicClient, wrappedHft };
}

export type BridgeTransferParams = {
  amount: string;
  recipient: string;
  token: BridgeTokenConfig;
  /** The bridge fee the person saw, in the smallest unit. It is paid on top of the amount. */
  shownFee: bigint;
  walletClient: WalletClient;
  address: Address;
};

// The ABI marks quote() as nonpayable, but it's a pure read - use an inline
// view ABI so viem's readContract accepts it.
const QUOTE_ABI = [
  {
    type: "function",
    name: "quote",
    stateMutability: "view",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "dest", type: "bytes" },
          { name: "to", type: "bytes" },
          { name: "amount", type: "uint256" },
          { name: "timeout", type: "uint64" },
          { name: "relayerFee", type: "uint256" },
          { name: "data", type: "bytes" },
        ],
      },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

/** Before the request is sent, a network that cannot be read means that no coins moved. */
const read = <T>(work: Promise<T>): Promise<T> =>
  work.catch((cause) => { throw cause instanceof BridgeStopped ? cause : new BridgeStopped("unread", cause); });

/**
 * Send coins from the source network to the wallet on this chain.
 *
 * A BridgeStopped error says that no coins moved, and why. Any other error after the wallet was asked
 * leaves the outcome unknown.
 */
export async function transferTokens(params: BridgeTransferParams) {
  const { amount, recipient, token, shownFee, walletClient, address } = params;

  const amountWei = bridgeUnits(amount, token.decimals);
  const hftAddress = (token.chains.sepolia?.hftAddress ?? "") as Address;
  if (!hftAddress) {
    throw new Error(
      `No HFT address configured for ${token.ticker} on Sepolia. ` +
        "Obtain the WrappedHFT contract address from the Hyperbridge team."
    );
  }

  const { publicClient, wrappedHft } = createHelpers(hftAddress, walletClient);
  const to: HexString = u8aToHex(decodeAddress(recipient, false));

  // With a relayer fee above 0 the contract would pull WETH9 from the caller on the isWeth=true
  // path, which fails without an approval for it.
  // The ISMP dispatch fee is covered by msg.value on this testnet (fee = 0).
  const sendParams = {
    dest: toHex(_substrateChain.stateMachineId),
    to,
    amount: amountWei,
    // Our contract is made for requests that never expire: they arrive when our relayer can deliver them.
    timeout: 0n,
    relayerFee: RELAYER_FEE,
    data: "0x" as `0x${string}`,
  } as const;

  await checkAgreedTerms(token, true, amountWei, shownFee);

  // When isWeth=true the contract wraps native ETH itself - no ERC20 approval.
  const isWeth = (await read(publicClient.readContract({
    address: hftAddress,
    abi: WrappedHyperFungibleTokenABI,
    functionName: "isWeth",
  }))) as boolean;

  if (!isWeth) {
    await allowAmount({
      publicClient, walletClient, chain: sepolia, token: (token.chains.sepolia?.address ?? "") as Address,
      spender: hftAddress, owner: address, amount: amountWei + shownFee,
    });
    // The approval can take minutes, and an older one can cover more than the fee that was shown.
    await checkAgreedTerms(token, true, amountWei, shownFee);
  }

  // The contract on the test network does not answer quote() and takes a request without a fee, so a
  // quote it turns down counts as zero. The trial below is what decides.
  const nativeValue = (await read(publicClient.readContract({
    address: hftAddress,
    abi: QUOTE_ABI,
    functionName: "quote",
    args: [sendParams],
  }).catch((cause) => { if (saidNo(cause)) return 0n; throw cause; }))) as bigint;

  // When isWeth=true, msg.value must cover both the bridge amount and the fee
  // because the contract wraps native ETH internally (no separate ERC20 lock).
  const value = isWeth ? amountWei + nativeValue : nativeValue;

  // Try this exact request without sending it. One the network would turn down costs its fee for nothing.
  await read(publicClient.simulateContract({
    address: hftAddress, abi: WrappedHyperFungibleTokenABI, functionName: "send", args: [sendParams], value, account: address,
  }).catch((cause) => { throw saidNo(cause) ? new BridgeStopped("trial", cause) : cause; }));

  const hash = await wrappedHft.write.send([sendParams], { value, account: address, chain: sepolia });

  let receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
  // One block can still be replaced, and the request can then succeed in another. Say no only when it stays no.
  if (receipt.status !== "success") {
    await publicClient.waitForTransactionReceipt({ hash, confirmations: 3 });
    // Asked again: the wait gives back the receipt it first saw.
    receipt = await publicClient.getTransactionReceipt({ hash });
  }
  if (receipt.status !== "success") throw new BridgeStopped("refused");
  // A wallet can replace a request with an empty one, which also succeeds. Only the bridge's own event counts.
  const sent = parseEventLogs({ abi: HOST_MODULE.ABI, logs: receipt.logs });
  if (!sent.some(({ eventName }) => eventName === "PostRequestEvent")) throw new Error("The receipt holds no bridge request");

  return hash;
}
