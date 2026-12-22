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
import { OrderReferenceFile, type OrderScope } from "./OrderReferenceFile";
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
  return { id: "", unreadable: true };
}

function ScopedPanel({ storageKey, scope, account, genesis, market, visible, onForget, children }: PanelProps & {
  storageKey: string | null; scope: OrderScope | null; account: string; genesis?: string;
}) {
  const [reference, setReference] = useState(() => readReference(storageKey));
  const [choice, choose] = useState<PastOrderChoice>({ id: reference.id });
  function follow(number: number) {
    if (Number.isSafeInteger(number) && number > 0) remember(String(number));
  }
  function remember(id: string) {
    if (!storageKey) return;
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
      {scope && <OrderReferenceFile scope={scope} followed={reference.id} onFollow={remember} />}
      {reference.unreadable && <p role="status">{indexerSetting.state === "ready" ? T.followReadFailed : T.followReadNoIndex}</p>}
      {reference.notice && <p role="status">{reference.notice}</p>}
      {indexerSetting.state === "ready"
        ? <PastOrderLookup url={indexerSetting.url} genesis={genesis} account={account} market={market} choice={choice} />
        : <>
          {!reference.unreadable && <p>{T.pastNoIndex}</p>}
          <Link className="text-accent-2 underline" to={historyLink(HISTORY_TAB.orders)}>{T.history}</Link>
        </>}
    </div>}
    {children(storageKey ? follow : undefined)}
  </>;
}

export function FollowedOrderPanel(props: PanelProps) {
  const { mainAddress } = useTrader();
  const config = venueConfig.ok ? venueConfig.config : undefined;
  const wallet = accountHex(mainAddress);
  const scope: OrderScope | null = config && wallet.ok ? {
    genesisHash: config.genesisHash.toLowerCase(), pallet: config.pallet, venueId: config.venueId,
    account: wallet.hex, market: props.market,
  } : null;
  // Keep the original tab key so existing follows survive the update.
  const key = JSON.stringify([config?.genesisHash.toLowerCase(), config?.pallet, config?.venueId, scope?.account ?? mainAddress, props.market]);
  const storageKey = scope ? "orderbook.followed-order.v1:" + key : null;
  return <ScopedPanel key={key} {...props} account={mainAddress} genesis={config?.genesisHash} scope={scope} storageKey={storageKey} />;
}
