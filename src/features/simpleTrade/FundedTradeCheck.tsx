import { useEffect, useRef, useState } from "react";
import type { Balance } from "@orderbook/core/utils/orderbookService/types";
import { transferDeadline } from "@orderbook/core/utils/orderbookService/venue/transferDeadline";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { fundingShortfall } from "@/lib/wallet/fundingDraft";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { Button } from "@/ui";

type Check = "checkingFundedBalance" | "fundedBalanceUnknown" | "fundedBalanceShort" | "fundedQuoteUnavailable";

// Mounts only after this move's receipt passes the exchange progress check.
export function FundedTradeCheck(props: {
  assetId: string; budget: string; read: () => Promise<Balance[] | null>; review: (available: string) => boolean;
  /** Asks for this device's password when it is needed, then runs the check the user pressed. */
  unlock: (check: () => Promise<void>) => void;
}) {
  const latest = useRef(props); latest.current = props;
  const active = useRef<AbortController | null>(null);
  const [message, setMessage] = useState<Check>("checkingFundedBalance");
  const check = async () => {
    if (active.current) return;
    const job = new AbortController();
    active.current = job;
    setMessage("checkingFundedBalance");
    try {
      const rows = await transferDeadline(() => latest.current.read(), 10_000, job.signal);
      job.signal.throwIfAborted();
      const { assetId, budget, review } = latest.current;
      const matches = rows?.filter(row => row.asset?.id === assetId);
      const available = matches?.length === 1 ? balanceText(matches[0].freeText) : null;
      if (available === null) setMessage("fundedBalanceUnknown");
      else if (fundingShortfall(budget, available) !== null) setMessage("fundedBalanceShort");
      else if (!review(available)) setMessage("fundedQuoteUnavailable");
    } catch {
      if (!job.signal.aborted) setMessage("fundedBalanceUnknown");
    } finally {
      if (active.current === job) active.current = null;
    }
  };
  useEffect(() => {
    void check();
    return () => { active.current?.abort(); active.current = null; };
  }, []);
  return <div>
    <p role="status">{T[message]}</p>
    {message !== "checkingFundedBalance" && <Button variant="secondary" onClick={() => latest.current.unlock(check)}>{T.retryFundedBalance}</Button>}
  </div>;
}
