import type { ApiPromise } from "@polkadot/api";
import type { VenueConfig } from "@/venue/config";
import { ss58 } from "@/venue/codec";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { removalFeeError, type RemovalFeeQuote } from "@/lib/account/removalFee";
import { VenueError } from "@/venue/errors";
import type { ChainCalls, Extrinsic } from "./chain";

type Config = Pick<VenueConfig, "genesisHash" | "venueId" | "nativeSymbol" | "nativeDecimals">;
const version = (api: ApiPromise) => {
  const specVersion = api.runtimeVersion.specVersion.toString();
  const transactionVersion = api.runtimeVersion.transactionVersion.toString();
  if (![specVersion, transactionVersion].every((v) => /^(0|[1-9][0-9]*)$/.test(v) && BigInt(v) < 2n ** 32n)) return removalFeeError(T.feeFailed);
  return { specVersion, transactionVersion };
};

// Read only. paymentInfo uses a fake signature internally; it never opens a wallet
// or broadcasts. Keep the exact call so pre-sign review and signing cannot diverge.
export const quoteRemovalFee = async (api: ApiPromise, config: Config, main: string, proxy: string, calls: ChainCalls): Promise<{
  quote: RemovalFeeQuote; call: Extrinsic;
}> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([(async () => {
      ss58(main); ss58(proxy);
      await api.isReady;
      if (api.genesisHash.toHex().toLowerCase() !== config.genesisHash.toLowerCase()) return removalFeeError(T.feeChanged);
      if (!/^[A-Za-z0-9]{1,12}$/.test(config.nativeSymbol) || !Number.isInteger(config.nativeDecimals) || config.nativeDecimals < 0 || config.nativeDecimals > 38) return removalFeeError(T.feeMismatch);
      const runtime = version(api);
      const call = await calls.removeProxy(proxy);
      const [payment, props] = await Promise.all([call.paymentInfo(main, { tip: 0 }), api.rpc.system.properties()]);
      const after = version(api);
      if (runtime.specVersion !== after.specVersion || runtime.transactionVersion !== after.transactionVersion) return removalFeeError(T.feeChanged);
      const fee = payment.partialFee.toString();
      const callHex = call.method.toHex();
      if (!/^(0|[1-9][0-9]*)$/.test(fee) || fee.length > 39 || BigInt(fee) >= 2n ** 128n || !/^0x(?:[0-9a-f]{2})+$/i.test(callHex)) return removalFeeError(T.feeFailed);
      // Do not read registry.chainTokens/chainDecimals: they invent defaults when
      // system_properties omits these fields, as the backend dev node does.
      const names = props.tokenSymbol.isSome ? Array.from(props.tokenSymbol.unwrap(), (s) => s.toString()) : null;
      const places = props.tokenDecimals.isSome ? Array.from(props.tokenDecimals.unwrap(), (n) => n.toString()) : null;
      if ((names !== null || places !== null) && (!names || !places || names.length !== 1 || places.length !== 1 ||
        names[0] !== config.nativeSymbol || places[0] !== String(config.nativeDecimals))) return removalFeeError(T.feeMismatch);
      return { call, quote: { main, proxy, genesisHash: config.genesisHash, venueId: config.venueId,
        callHex, ...runtime, fee, symbol: config.nativeSymbol, decimals: config.nativeDecimals,
        tokenSource: names ? "node" as const : "settings" as const, quotedAt: Date.now() } };
    })(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("fee lookup timeout")), 15_000);
    })]);
  } catch (error) {
    if (error instanceof VenueError && error.reason === "removal_fee_review") throw error;
    return removalFeeError(T.feeFailed);
  } finally { clearTimeout(timer); }
};
