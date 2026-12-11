import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTrader } from "@orderbook/core/hooks/venueQueries";
import { indexerSetting } from "@/config/indexer";
import { venueConfig } from "@/config/venue";
import { WAITING_TRADES as T } from "@/copy/waitingTrades";
import { historyHeight } from "@/lib/account/removalHistory";
import { accountHex } from "@/lib/indexer/account";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { Button } from "@/ui";
import { PastOrderLookup, type PastOrderChoice } from "./PastOrderLookup";

type PanelProps = { market: string; visible: boolean; onForget: () => void; children: (follow?: (id: number) => void) => ReactNode };
type Reference = { id: string; unreadable?: boolean; notice?: string };

function readReference(key: string | null): Reference {
  if (!key) return { id: "" };
  try {
    const id = sessionStorage.getItem(key);
    if (id === null) return { id: "" };
    if (historyHeight(id) && id !== "0") return { id };
  } catch { /* A tab can disable storage. Manual lookup still works. */ }
  return { id: "", unreadable: true, notice: T.followReadFailed };
}

function ScopedPanel({ storageKey, account, genesis, market, visible, onForget, children }: PanelProps & {
  storageKey: string | null; account: string; genesis?: string;
}) {
  const [reference, setReference] = useState(() => readReference(storageKey));
  const [choice, choose] = useState<PastOrderChoice>({ id: reference.id });
  function follow(number: number) {
    if (!storageKey || !Number.isSafeInteger(number) || number < 1) return;
    const id = String(number);
    let notice: string | undefined;
    try { sessionStorage.setItem(storageKey, id); }
    catch { notice = T.followSaveFailed; }
    setReference({ id, notice });
    choose({ id });
  }
  function forget() {
    if (!storageKey) return;
    try { sessionStorage.removeItem(storageKey); }
    catch { setReference({ ...reference, notice: T.followForgetFailed }); return; }
    setReference({ id: "" });
    choose({ id: "", clearIf: reference.id });
    onForget();
  }
  return <>
    {visible && account && genesis && <div className="min-w-0 space-y-2 py-2">
      {storageKey && <p className="text-xs text-muted">{T.followScope}</p>}
      {(reference.id || reference.unreadable) && <div className="saved-order-actions flex flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
        {reference.id && <p>{T.followed(reference.id)}</p>}
        {reference.id && indexerSetting.state === "ready" && <Button size="sm" variant="secondary" onClick={() => choose({ id: reference.id })}>
          {T.useOrder(reference.id)}
        </Button>}
        <Button size="sm" variant="secondary" onClick={forget}>{T.forget}</Button>
      </div>}
      {reference.notice && <p role="status">{reference.notice}</p>}
      {indexerSetting.state === "ready"
        ? <PastOrderLookup url={indexerSetting.url} genesis={genesis} account={account} market={market} choice={choice} />
        : <><p>{T.pastNoIndex}</p><Link className="text-accent-2 underline" to={historyLink(HISTORY_TAB.orders)}>{T.history}</Link></>}
    </div>}
    {children(storageKey ? follow : undefined)}
  </>;
}

export function FollowedOrderPanel(props: PanelProps) {
  const { mainAddress } = useTrader();
  const config = venueConfig.ok ? venueConfig.config : undefined;
  const wallet = accountHex(mainAddress);
  const scope = JSON.stringify([config?.genesisHash.toLowerCase(), config?.pallet, config?.venueId, wallet.ok ? wallet.hex : mainAddress, props.market]);
  const storageKey = config && wallet.ok ? "orderbook.followed-order.v1:" + scope : null;
  return <ScopedPanel key={scope} {...props} account={mainAddress} genesis={config?.genesisHash} storageKey={storageKey} />;
}
