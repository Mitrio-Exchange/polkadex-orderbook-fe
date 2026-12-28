import { useCallback, useEffect, useState } from "react";
import type { BridgeTokenConfig } from "@/config/bridge";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { readBridgeTerms, type BridgeTerms } from "./terms";

const AGAIN_MS = 30_000;

export type BridgeTermsState =
  | { status: "reading" | "closed" | "unread"; terms?: undefined }
  | { status: "ready"; terms: BridgeTerms };

/**
 * The rules for the coin and the direction on the screen, read again while the page is open.
 * Rules of another choice are never given.
 */
export function useBridgeTerms(token: BridgeTokenConfig, inbound: boolean): BridgeTermsState & { refresh: () => void } {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  const scope = `${token.id} ${inbound} ${revision}`;
  const [last, setLast] = useState<{ scope: string; state: BridgeTermsState }>();

  useEffect(() => {
    let newest = 0;
    const look = () => {
      const turn = newest += 1;
      // An answer that a later one has overtaken is old.
      const keep = (state: BridgeTermsState) => { if (turn === newest) setLast({ scope, state }); };
      readBridgeTerms(token, inbound).then(
        (terms) => keep({ status: "ready", terms }),
        (cause) => keep({ status: cause instanceof BridgeStopped && cause.reason === "closed" ? "closed" : "unread" }),
      );
    };
    look();
    const again = setInterval(look, AGAIN_MS);
    return () => { newest = -1; clearInterval(again); };
    // The scope names the coin, the direction and the revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  return { ...(last?.scope === scope ? last.state : { status: "reading" as const }), refresh };
}
