import { Fragment, ReactNode, useMemo } from "react";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { Toaster, toast } from "sonner";
import {
  TransactionManagerProvider,
  UserAccountsProvider,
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

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
  // react-query v5 removed the per-query `onError` callback (it survives only on
  // useMutation), so the error toasts the core hooks used to raise individually
  // now live here, once, for every query. Mirrors apps/hestia.
  queryCache: new QueryCache({
    onError: (error) => {
      // Was `String(error ?? "")` guarded by `if (message)`, which meant a
      // rejection carrying nothing produced NO toast at all - a failed query
      // that looked like a query that never ran.
      notify("error", error);
    },
  }),
});

/** Derive the active market id from the URL (/trading/:id) for the realtime subscription. */
function useMarketIdFromPath(): string {
  const { pathname } = useLocation();
  return useMemo(() => {
    const m = pathname.match(/\/trading\/([^/?]+)/);
    return m?.[1] ?? "DOTUSDT";
  }, [pathname]);
}

/**
 * Replicates apps/hestia's DynamicProviders tree so this app is wired to the real
 * Polkadex backend (on-chain via @aksumite/chain-api + off-chain engine via the
 * Apollo GraphQL client in src/core/config/graphql.ts).
 */
export const Providers = ({ children }: { children: ReactNode }) => {
  const marketId = useMarketIdFromPath();

  return (
    <Fragment>
      <Toaster
        theme="dark"
        position="top-right"
        expand
        closeButton
        toastOptions={{
          style: {
            background: "var(--surface)",
            border: "1px solid var(--border)",
            color: "var(--text)",
          },
        }}
      />
      <QueryClientProvider client={queryClient}>
        <SettingProvider
          defaultToast={{
            onError: (title: unknown, description?: string) =>
              notify("error", title, description),
            onSuccess: (title: unknown, description?: string) =>
              notify("success", title, description),
            onInfo: (title: unknown, description?: string) =>
              notify("info", title, description),
          }}
        >
          <ExtensionsProvider>
            <ExtensionAccountsProvider network="polkadex" ss58={88} dappName="polkadex">
              <UserAccountsProvider>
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
              </UserAccountsProvider>
            </ExtensionAccountsProvider>
          </ExtensionsProvider>
        </SettingProvider>
      </QueryClientProvider>
    </Fragment>
  );
};
