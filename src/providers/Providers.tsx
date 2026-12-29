import { Fragment, ReactNode, useMemo } from "react";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { NetworkAccounts } from "./NetworkAccounts";
import { setLockedOut } from "@/lib/account/lockedOut";
import { MARKET_SWITCH } from "@/copy/marketSwitch";
import { VenueError } from "@/venue/errors";
import { activeNetwork, scopedKey } from "@/config/activeNetwork";
import { useLocation } from "react-router-dom";
import { Toaster, toast } from "sonner";
import {
  TransactionManagerProvider,
  ExtensionsProvider,
  ExtensionAccountsProvider,
} from "@aksumite/react-providers";
import {
  SessionProvider,
  ProfileProvider,
  SubscriptionProvider,
  OrderbookServiceProvider,
  NativeApiProvider,
  SettingProvider,
  ConnectWalletProvider,
  WithdrawsProvider,
} from "@orderbook/core/providers";

import { isUnusableTitle, toastTitle } from "@/lib/notify/toastTitle";

/**
 * Show a toast, and report a title that was not usable.
 *
 * WHY THE SECOND HALF EXISTS (handover section 4.1)
 * MM already coerced with `String(title)`, so it never crashed the way OFE did.
 * But `String(undefined)` is the string "undefined", and a toast reading
 * "undefined" tells the user nothing while ALSO destroying whatever the engine
 * actually rejected. A guard that quietly substitutes a friendly fallback fixes
 * the appearance and keeps the information loss.
 *
 * So: render something usable, and shout about the titleless call, so a code
 * path producing errors with no message becomes a reported bug rather than a
 * generic toast nobody investigates.
 *
 * `console.error` rather than a thrown error, deliberately. This is the
 * notification layer; it must never be the thing that fails. Sentry picks the
 * console error up in a deployed environment.
 */
const notify = (
  kind: "error" | "success" | "info",
  title: unknown,
  description?: string
) => {
  if (isUnusableTitle(title)) {
    console.error(
      "[notify] a toast was raised with no usable title. Original value:",
      title,
      description ? `description: ${description}` : ""
    );
  }
  toast[kind](toastTitle(title), { description });
};

/*
  MODULE SCOPE, NOT AN INLINE PROP (learnings 7.2a, the upstream rule).

  This was written inline as `defaultToast={{ onError: ..., onSuccess: ... }}`.
  An object literal in JSX is a new object on every render, so every consumer of
  the settings context was invalidated on every render - and the subscription
  provider's handlers close over exactly these callbacks.

  In OFE that chain ended with websocket effects listing those handlers in their
  dependency arrays, so notifying the user tore down the subscription that had
  just delivered the event. The effects are fixed at the other end too (handlers
  read through refs), but leaving this inline would keep re-rendering every
  consumer of the context for no reason, and would re-arm the same trap for the
  next thing that depends on it.

  `notify` closes over nothing but module imports, so this can live out here and
  have one identity for the life of the module.
*/
/* Same reason as defaultToast below: a literal here is a new object per render.
   Lower stakes - sonner is not feeding a context anything subscribes to - but
   there is no reason to keep re-creating it. */
const toastOptions = {
  style: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    color: "var(--text)",
  },
};

const defaultToast = {
  onError: (title: unknown, description?: string) => notify("error", title, description),
  onSuccess: (title: unknown, description?: string) => notify("success", title, description),
  onInfo: (title: unknown, description?: string) => notify("info", title, description),
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
  // react-query v5 removed the per-query `onError` callback (it survives only on
  // useMutation), so the error toasts the core hooks used to raise individually
  // now live here, once, for every query. Mirrors apps/hestia.
  queryCache: new QueryCache({
    onError: (error, query) => {
      // Not a failure: LockedNotice asks for the key, on the page that needs it (#403).
      if (error instanceof VenueError && error.kind === "locked") return setLockedOut(true);
      if (query.meta?.errorShownInline) return;
      if (error instanceof VenueError && error.endpoint === "GET /v1/markets") {
        return notify("error", MARKET_SWITCH.failed, MARKET_SWITCH.retryHint);
      }
      // Was `String(error ?? "")` guarded by `if (message)`, which meant a
      // rejection carrying nothing produced NO toast at all - a failed query
      // that looked like a query that never ran.
      notify("error", error);
    },
  }),
});

/**
 * The active market id from the URL (/trading/:id), for the realtime
 * subscription.
 *
 * NO MARKET IS AN ANSWER (learnings 1.8). This used to fall back to the literal
 * "DOTUSDT" - a pair that does not exist on this deployment. The blast radius
 * was small, because `/trading` redirects immediately and the subscription
 * provider nulls the market off every other route, so it could only subscribe to
 * a phantom for the one render before the redirect. Small is not zero, and the
 * shape is the problem: a hardcoded default naming one instance is correct only
 * until the market list changes, and nothing reports when it stops being.
 *
 * Returning "" means the provider's existing `if (!market) return` guards do the
 * right thing. A route that names no market subscribes to nothing, which is the
 * honest reading of a route that names no market.
 */
function useMarketIdFromPath(): string {
  const { pathname } = useLocation();
  return useMemo(() => {
    const m = pathname.match(/\/trading\/([^/?]+)/);
    return m?.[1] ?? "";
  }, [pathname]);
}

/**
 * Replicates apps/hestia's DynamicProviders tree, wired to the venue: its gateway
 * and the chain it settles on, through src/core/utils/orderbookService/venue.
 */
export const Providers = ({ children }: { children: ReactNode }) => {
  const marketId = useMarketIdFromPath();

  return (
    <Fragment>
      {/*
        Stacked, not expanded: laid out in full, three notices reached down over
        the Advanced form's Buy and Sell, and a pointer on them kept them there,
        so the next order could not be started until they went. Hovering the
        stack still opens it. Keep notices above the header (30) and below
        modal controls (50) so a background error cannot intercept Close.
      */}
      <div data-notice-host className="contents">
        <Toaster
          theme="dark"
          position="top-right"
          offset={{ top: "var(--notice-top, 32px)" }}
          mobileOffset={{ top: "var(--notice-top, 16px)" }}
          className="!z-40"
          closeButton
          toastOptions={toastOptions}
        />
      </div>
      <QueryClientProvider client={queryClient}>
        <SettingProvider defaultToast={defaultToast}>
          <ExtensionsProvider>
            <ExtensionAccountsProvider network={scopedKey("polkadex")} ss58={activeNetwork.ss58} dappName="polkadex">
              <NetworkAccounts>
                <ProfileProvider>
                  <NativeApiProvider>
                    <OrderbookServiceProvider>
                      <SessionProvider>
                        <SubscriptionProvider marketId={marketId}>
                          <TransactionManagerProvider>
                            <ConnectWalletProvider>
                              {/*
                                WITHOUT THIS, WITHDRAWN FUNDS CANNOT BE
                                REACHED. Moving trading -> funding is two
                                steps: the engine queues the withdrawal, and
                                then `ocex.claimWithdraw` releases it. This
                                provider owns the second step, and it was never
                                mounted - so the app did the first, told the
                                user the money "will be credited in a few
                                minutes", and offered nothing that could ever
                                make that true.

                                Inside ConnectWalletProvider because claiming
                                needs the signing account.
                              */}
                              <WithdrawsProvider>{children}</WithdrawsProvider>
                            </ConnectWalletProvider>
                          </TransactionManagerProvider>
                        </SubscriptionProvider>
                      </SessionProvider>
                    </OrderbookServiceProvider>
                  </NativeApiProvider>
                </ProfileProvider>
              </NetworkAccounts>
            </ExtensionAccountsProvider>
          </ExtensionsProvider>
        </SettingProvider>
      </QueryClientProvider>
    </Fragment>
  );
};
