import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { SubmittableExtrinsic } from "@polkadot/api/types";
import { ISubmittableResult } from "@polkadot/types/types";
import { venueConfig } from "@/config/venue";
import { unitsText } from "../utils/orderbookService/venue/units";
import { useNativeApi } from "../providers/public/nativeApi";

export interface TransactionFeeProps {
  extrinsicFn: () => SubmittableExtrinsic<"promise", ISubmittableResult> | null;
  sender: string;
}
const initialData = { fee: 0, feeText: null as string | null, hash: "", extrinsicName: "", palletName: "" };

async function withinDeadline<T>(read: Promise<T>, signal: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort = () => {};
  const stopped = new Promise<never>((_, reject) => {
    abort = () => reject(new Error("Fee check cancelled"));
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    timer = setTimeout(() => reject(new Error("Fee check timed out")), 10_000);
  });
  try { return await Promise.race([read, stopped]); }
  finally { clearTimeout(timer); signal.removeEventListener("abort", abort); }
}

export function useTransactionFee({ extrinsicFn, sender }: TransactionFeeProps) {
  const { connected, api } = useNativeApi();
  const runtime = api?.runtimeVersion?.specVersion?.toString();
  const built = useMemo(() => {
    try {
      const extrinsic = extrinsicFn();
      return extrinsic ? { extrinsic, hex: extrinsic.toHex() } : null;
    } catch { return null; } // Metadata or asset details may not be ready yet.
  }, [extrinsicFn, runtime]);
  const config = venueConfig.ok ? venueConfig.config : null;
  const enabled = !!(connected && api && api.isConnected !== false && config && sender.trim() && built);
  const { data, isFetching, isSuccess, isError, fetchStatus, refetch } = useQuery({
    enabled,
    // Factory source text is identical across amounts, coins and closures.
    // Price the encoded call, on this runtime, for this sender instead.
    queryKey: ["transactionFees", config?.genesisHash, config?.rpcUrl, config?.nativeDecimals,
      runtime, sender, built?.hex],
    staleTime: 0,
    refetchInterval: 12_000,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!built || !config) throw new Error("No transfer to quote");
      const res = await withinDeadline(built.extrinsic.paymentInfo(sender), signal);
      const units = res.partialFee.toString();
      if (!/^\d+$/.test(units)) throw new Error("Invalid network fee");
      const feeText = unitsText(units, config.nativeDecimals);
      const meta = built.extrinsic.meta.toHuman();
      return {
        fee: Number(feeText), // Compatibility only; transfer limits use feeText.
        feeText,
        hash: built.extrinsic.hash.toString(),
        extrinsicName: meta?.name?.toString() ?? "",
        palletName: (meta?.docs as string[] | undefined)?.[0] ?? "",
      };
    },
  });
  const success = enabled && isSuccess && !isFetching;
  return { ...(success ? data! : initialData), success, loading: enabled && isFetching,
    canRetry: enabled && isError && fetchStatus === "idle",
    refresh: () => enabled ? refetch({ cancelRefetch: false }) : Promise.resolve(null) };
}
