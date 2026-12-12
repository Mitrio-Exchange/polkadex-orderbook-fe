import { ApiPromise, WsProvider } from "@polkadot/api";
import { web3Enable, web3FromAddress } from "@polkadot/extension-dapp";
import { bridgeUnits } from "@/lib/bridge/units";

import { BRIDGE_CHAINS } from "@/config/bridge";
import type { EvmChainConfig, SubstrateChainConfig } from "@/config/bridge";

const _substrateChain = BRIDGE_CHAINS.polkadex as SubstrateChainConfig;
const _evmChain = BRIDGE_CHAINS.sepolia as EvmChainConfig;

const POLKADEX_WS_URL = _substrateChain.wsUrl;

let apiInstance: ApiPromise | null = null;

async function getApi(): Promise<ApiPromise> {
  if (apiInstance && apiInstance.isConnected) return apiInstance;
  const provider = new WsProvider(POLKADEX_WS_URL);
  apiInstance = await ApiPromise.create({ provider });
  return apiInstance;
}

/**
 * Read an asset's decimals from `assets.metadata` on chain.
 *
 * Throws rather than falling back to a guess. This value scales a transfer
 * amount, so being wrong by a factor of 10^n moves the wrong quantity of funds -
 * refusing to build the extrinsic is strictly better than proceeding on an
 * assumption.
 */
async function getAssetDecimals(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  api: any,
  assetId: number
): Promise<number> {
  const meta = await api.query.assets.metadata(assetId);
  const decimals = meta?.toJSON?.()?.decimals;

  if (!Number.isInteger(decimals) || decimals <= 0 || decimals > 255) {
    throw new Error(
      `Could not read decimals for Polkadex asset ${assetId} from assets.metadata. Refusing to build a transfer without a known scale.`
    );
  }
  return decimals;
}

export type SubstrateToEvmParams = {
  amount: string;
  recipient: string; // EVM 0x address on Sepolia
  senderAddress: string; // Substrate ss58 address on Polkadex
  assetId: number;
  /** Compare only. The fresh read is the sole source of the scale. */
  expectedDecimals?: number;
  /** Relayer fee in the same asset+units as `amount`. Default 0 (testnet). */
  relayerFee?: number;
};

// TODO(hft-migration): Replace with new HFT pallet extrinsic once Polkadex team
// confirms the exact call name. Based on pallet-hyper-fungible-token, the call
// is api.tx.hyperFungibleToken.send(). Verify on-chain before going to mainnet.
export async function transferSubstrateToEvm(
  params: SubstrateToEvmParams
): Promise<string> {
  const {
    amount,
    recipient,
    senderAddress,
    assetId,
    // Human units of the SAME asset as `amount`; scaled with the same decimals
    // below. Testnet callers omit it (relayers are subsidised); on mainnet the
    // relayer fee is pulled from the sender's asset balance, so it must be both
    // budgeted for in the UI and attached here.
    relayerFee = 0,
  } = params;

  if (!recipient.startsWith("0x")) {
    throw new Error("Recipient must be an EVM address starting with 0x");
  }

  if (!Number.isSafeInteger(assetId) || assetId < 0) throw new Error("Invalid bridge asset id");
  // Check the selected asset and its scale before asking for wallet access.
  const api = await getApi();

  // Guard: confirm the HFT pallet is deployed on this chain
  if (!api.tx.hyperFungibleToken?.send) {
    throw new Error(
      "hyperFungibleToken.send extrinsic not found on this Polkadex node. " +
        "The chain may not have deployed the HFT pallet yet."
    );
  }

  const decimals = await getAssetDecimals(api, assetId);
  if (params.expectedDecimals !== undefined && params.expectedDecimals !== decimals) {
    throw new Error("Bridge asset scale changed");
  }
  const amountBigInt = bridgeUnits(amount, decimals);
  const relayerFeeBigInt = relayerFee === 0 ? 0n : bridgeUnits(String(relayerFee), decimals);

  // ── Enable extensions ─────────────────────────────────────────────
  const extensions = await web3Enable("Polkadex Bridge");
  if (extensions.length === 0) {
    throw new Error(
      "No Polkadot extension found. Please install Polkadot.js, Talisman, or SubWallet."
    );
  }

  // ── Get signer from extension ─────────────────────────────────────
  let injector: Awaited<ReturnType<typeof web3FromAddress>>;
  try {
    injector = await web3FromAddress(senderAddress);
  } catch {
    throw new Error(
      `Account "${senderAddress}" not found in any browser extension. ` +
        `Make sure it is imported in Polkadot.js / Talisman / SubWallet.`
    );
  }

  const signer = injector.signer;
  if (!signer?.signPayload) {
    throw new Error(
      "Extension signer does not support signPayload - please update your wallet extension."
    );
  }

  // The IsmpHostStateMachine enum on Polkadex is SCALE-encoded as a tagged
  // variant, not a string. Polkadot.js rejects "EVM-11155111" - it needs the
  // object form { Evm: chainId }.
  const destinationEnum = { Evm: _evmChain.chainId };

  // ── Build and sign tx ─────────────────────────────────────────────
  // pallet-hyper-fungible-token send extrinsic:
  //   asset_id      → the Polkadex asset ID for WETH (3)
  //   destination   → target state machine as IsmpHostStateMachine enum
  //   recipient     → EVM 0x address bytes (20 bytes)
  //   amount        → transfer amount in asset's native units
  //   timeout       → seconds until request expires
  //   relayer_fee   → 0 (non-zero pulls from user's asset balance; testnet works fine with 0)
  //   call_data     → None
  const sendParams = {
    assetId,
    destination: destinationEnum,
    recipient,
    amount: amountBigInt,
    timeout: BigInt(3600),
    relayerFee: relayerFeeBigInt,
    callData: null,
  };

  const txHash = await new Promise<string>((resolve, reject) => {
    api.tx.hyperFungibleToken
      .send(sendParams)
      .signAndSend(senderAddress, { signer }, ({ status, dispatchError }) => {
        if (dispatchError) {
          if (dispatchError.isModule) {
            const decoded = api.registry.findMetaError(dispatchError.asModule);
            reject(
              new Error(
                `${decoded.section}.${decoded.name}: ${decoded.docs.join(" ")}`
              )
            );
          } else {
            reject(new Error(dispatchError.toString()));
          }
          return;
        }

        if (status.isInBlock) {
          const txHash = status.asInBlock.toHex();
          resolve(txHash);
        }
      })
      .catch(reject);
  });

  return txHash;
}
