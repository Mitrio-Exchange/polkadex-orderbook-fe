import { SHELL } from "@/copy/shell";
import { ServiceStatus } from "./ServiceStatus";
import { useNativeApi } from "@orderbook/core/providers/public/nativeApi";

import {
  connectionWarning,
  shouldWarnAboutConnection,
} from "@/lib/chain/connectionStatus";

/**
 * Tell the user when the chain is unreachable.
 *
 * MM rendered the connection state NOWHERE. The provider knows: it catches the
 * RPC bootstrap failure and leaves `{ connected: false, connecting: false }`.
 * Nothing read it, so a user whose node was unreachable saw a normal-looking
 * app, pressed Buy, and got "You are not connected to blockchain" as a toast -
 * discovering at the moment of committing money what the app had known for a
 * minute.
 *
 * WHERE IT SITS, AND WHY THAT IS THE POINT
 * At the top of the shell, in normal flow, on every viewport. OFE's equivalent
 * lived in a footer that was only `fixed bottom-0` on desktop, so on a phone it
 * sat at the end of the document and a user on the trading screen never scrolled
 * to it. Every Sentry occurrence of that bug was iOS. Fixing the wording without
 * moving the surface would have fixed the half nobody was reporting.
 *
 * WHEN IT SHOWS
 * Only when the connection is unavailable - never while connecting. That rule
 * lives in `shouldWarnAboutConnection` and is tested there. A banner that
 * appears on every page load is one people stop seeing, and then it is missing
 * on the load that matters.
 */
export function ConnectionBanner() {
  const api = useNativeApi();

  const warn = shouldWarnAboutConnection(api);

  return (<>
    {warn && <div
      // `alert` rather than `status`: this is not progress, it is a condition
      // that stops the user doing what they came to do.
      role="alert"
      data-connection-warning
      className="relative w-full bg-failure/12 border-b border-failure/45 text-text px-4 py-2 text-xs text-center"
    >
      {connectionWarning()}
      {import.meta.env.VITE_VENUE_FALLBACK_RPC_URL && <div>
        <p>{SHELL.reloadNotice}</p>
        <button type="button" className="min-h-11 px-3 underline" onClick={() => window.location.reload()}>{SHELL.checkNodes}</button>
      </div>}
    </div>}
    <ServiceStatus historyShown={warn} />
  </>);
}
