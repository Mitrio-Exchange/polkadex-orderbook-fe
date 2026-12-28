import type { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { depositNodeUrl } from "@/lib/wallet/depositNode";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { RecoveryNodeChoice } from "@/components/common/RecoveryNodeChoice";

export function DepositNodeChoice({ recovery: r, hash, onCheckFocus, statusId }: {
  recovery: ReturnType<typeof useDepositRecovery>; hash: string;
  onCheckFocus?: (focused: boolean) => void; statusId?: string;
}) {
  return <RecoveryNodeChoice copy={T} busy={r.busy} parse={depositNodeUrl}
    onCheckFocus={onCheckFocus} statusId={statusId}
    onCheck={node => { void r.checkAtNode(hash, node); }} />;
}
