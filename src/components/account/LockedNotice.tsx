import { useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UNLOCK as T } from "@/copy/unlock";
import { isLockedOut, keyOpened, onLockedOutChange } from "@/lib/account/lockedOut";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { Button } from "@/ui";
import { UnlockModal } from "./UnlockModal";

/**
 * Shown on every page while the account waits for this device's key (story #403). Without it a
 * locked key in a new tab looked like a failure: "Could not read", with nothing to press.
 */
export function LockedNotice() {
  const waiting = useSyncExternalStore(onLockedOutChange, isLockedOut);
  const gate = useSigningGate();
  const client = useQueryClient();
  if (!waiting) return null;
  // Opening the key restarts the live updates (lib/account/lockedOut.ts). Reads that failed go
  // again. Another part of the page may have opened it already: then this only says so.
  const readAgain = () => {
    keyOpened();
    return client.refetchQueries({ predicate: ({ state }) => state.status === "error" });
  };
  return <div className="flex flex-wrap items-center justify-center gap-3 border-b border-border bg-surface-2 px-4 py-2 text-sm">
    <p role="status">{T.read}</p>
    <Button size="sm" className="min-h-[44px]" onClick={() => void gate.run(readAgain)}>{T.unlock}</Button>
    <UnlockModal open={!!gate.unlockFor} account={gate.pair} purpose={T.readPurpose} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </div>;
}
