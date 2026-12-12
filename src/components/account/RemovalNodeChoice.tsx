import type { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { removalNodeUrl } from "@/lib/account/removalNode";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { RecoveryNodeChoice } from "@/components/common/RecoveryNodeChoice";

export function RemovalNodeChoice({ recovery: r, hash }: { recovery: ReturnType<typeof useDeviceRemovalRecovery>; hash: string }) {
  return <RecoveryNodeChoice copy={T} busy={r.busy} parse={removalNodeUrl}
    onCheck={node => {
      // Search failures remain visible in the shared status panel.
      void r.checkAtNode(hash, node).catch(() => undefined);
    }} />;
}
