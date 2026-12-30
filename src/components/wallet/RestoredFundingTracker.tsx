import { Link } from "react-router-dom";
import { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { DEPOSIT_RECOVERY as R } from "@/copy/depositRecovery";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { historyLink, HISTORY_TAB } from "@/lib/routes/history";
import { DepositRecovery } from "./DepositRecovery";
import { TransferReference } from "./TransferResult";

export function RestoredFundingTracker({ mainAddress, assetId, hash }: {
  mainAddress: string; assetId: string; hash: string;
}) {
  const recovery = useDepositRecovery(mainAddress);
  const details = <DepositRecovery recovery={recovery} />;
  if (recovery.loading || recovery.failed) return details;
  const saved = recovery.attempt;
  if (saved?.hash.toLowerCase() === hash.toLowerCase() && saved.assetId === assetId) {
    return <details><summary className="cursor-pointer font-semibold min-h-[44px] py-3">
      {saved.outcome.state === "unknown" ? R.pending : R.title}
    </summary>{details}</details>;
  }
  return <div className="flex flex-col gap-3">
    <p role="status">{P.unknown}</p>
    <TransferReference hash={hash} />
    <Link className="flex items-center min-h-[44px] text-text underline trade-focus font-semibold" to={historyLink(HISTORY_TAB.deposits)}>{P.activity}</Link>
  </div>;
}
