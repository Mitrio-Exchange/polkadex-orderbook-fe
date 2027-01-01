import { useRef } from "react";
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";
import { deviceAmountText } from "@/lib/account/deviceScope";
import type { Asset } from "@orderbook/core/utils/orderbookService/types";
import type { DeviceScope } from "@orderbook/core/utils/orderbookService/venue/deviceAccess";

// Pair each term with its value even when the card only fits a single column.
const permissionRow = "grid max-w-[40em] grid-cols-[repeat(auto-fit,minmax(min(100%,10em),1fr))] gap-x-3";

export function DevicePermissions({ scope, block, dailyWindow, assets, keyLabel }: {
  keyLabel?: string;
  scope: DeviceScope | null; block: string; dailyWindow: string; assets: Asset[];
}) {
  const space = useRef<"pending" | "cancelled" | null>(null);
  const cancelSpace = () => {
    // Suppress native release too, even if another tap renewed the highlight.
    if (space.current === "pending") space.current = "cancelled";
  };
  const markets = scope?.markets ?? [];
  const quotes = new Set(markets.map((m) => m.split("_")[1]));
  const quote = quotes.size === 1 ? assets.find((a) => a.id === [...quotes][0]) : undefined;
  const knownUnits = quote && Number.isInteger(quote.decimal) && quote.decimal >= 0 && quote.decimal <= 38;
  const perOrder = scope?.perOrder ?? null;
  const rolling = scope?.rolling ?? null;
  const expires = scope?.expiresAt ?? null;
  const number = (value: string) => deviceAmountText(value, 0);
  const amount = (value: string | null) => value === null ? T.noLimit
    : knownUnits ? `${deviceAmountText(value, quote.decimal)} ${quote.ticker}` : T.rawUnits(number(value));
  const name = (id: string) => assets.find((a) => a.id === id)?.ticker || id;
  const capped = perOrder !== null || rolling !== null;

  return <section className="flex flex-col gap-2 text-xs border-t border-border pt-3">
    {perOrder === null && rolling === null && expires === null && <p className="border-l-2 border-attention/45 pl-2 text-text">{T.noCaps}</p>}
    <dl className="flex flex-col gap-2 [overflow-wrap:anywhere]">
      <div className={permissionRow}>
        <dt className="text-muted">{T.pairs}</dt>
        <dd>{markets.length ? <ul>{markets.map((m) => <li key={m} title={m}>{m.split("_").map(name).join(" / ")}</li>)}</ul> : T.allPairs}</dd>
      </div>
      <div className={permissionRow}>
        <dt className="text-muted">{T.perOrder}</dt><dd>{amount(perOrder)}</dd>
      </div>
      <div className={permissionRow}>
        <dt className="text-muted">{T.rolling}</dt><dd>{amount(rolling)}</dd>
      </div>
      <div className={permissionRow}>
        <dt className="text-muted">{T.expires}</dt><dd>{expires === null ? T.noEnd : number(expires)}</dd>
      </div>
    </dl>
    {expires !== null && <p className={BigInt(block) >= BigInt(expires) ? "border-l-2 border-attention/45 pl-2 text-text" : "text-muted"}>
      {BigInt(block) >= BigInt(expires) ? T.expired : T.notExpired}
    </p>}
    {capped && !knownUnits && <p className="text-muted">{quotes.size !== 1 ? T.sharedUnits : T.unitUnknown}</p>}
    {rolling !== null && <div className="text-muted flex flex-col gap-1">
      <p>{T.rollingHelp}</p><p>{T.windowUnknown}</p><p>{T.remainingUnknown}</p>
    </div>}
    <details className="text-muted">
      <summary
        className="cursor-pointer min-h-[44px] px-[6px] py-[12px] trade-focus-inset"
        aria-label={keyLabel ? T.details + " " + keyLabel : undefined}
        onBlur={cancelSpace}
        onClick={cancelSpace}
        onKeyDown={event => {
          if (event.key === "Escape") cancelSpace();
          if (event.key !== " " || event.defaultPrevented || event.nativeEvent.isComposing ||
              event.altKey || event.ctrlKey || event.metaKey) return;
          // Chromium can drop the native click when the touch highlight expires
          // during Space. Only take over a press that starts while already active.
          if (!event.repeat) space.current = event.currentTarget.matches(":active") ? "pending" : null;
          if (space.current) event.preventDefault();
        }}
        onKeyUp={event => {
          if (event.key !== " " || !space.current) return;
          event.preventDefault();
          const activate = space.current === "pending";
          space.current = null;
          if (activate) event.currentTarget.click();
        }}
      >{T.details}</summary>
      <p className="mt-2">{T.window(number(dailyWindow))}</p>
      <ul className="break-all mt-2">{markets.map((m) => <li key={m}>{m}</li>)}</ul>
      <dl className="mt-2 flex flex-col gap-2 [overflow-wrap:anywhere]">
        <div className={permissionRow}>
          <dt>{T.rawPerOrder}</dt><dd>{perOrder ?? T.noLimit}</dd>
        </div>
        <div className={permissionRow}>
          <dt>{T.rawRolling}</dt><dd>{rolling ?? T.noLimit}</dd>
        </div>
      </dl>
    </details>
  </section>;
}
