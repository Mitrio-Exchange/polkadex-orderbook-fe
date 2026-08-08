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
} from "@orderbook/core/providers";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
  // react-query v5 removed the per-query `onError` callback (it survives only on
  // useMutation), so the error toasts the core hooks used to raise individually
  // now live here, once, for every query. Mirrors apps/hestia.
  queryCache: new QueryCache({
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : String(error ?? "");
      if (message) toast.error(message);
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
              toast.error(String(title), { description }),
            onSuccess: (title: unknown, description?: string) =>
              toast.success(String(title), { description }),
            onInfo: (title: unknown, description?: string) =>
              toast.info(String(title), { description }),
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
                            <ConnectWalletProvider>{children}</ConnectWalletProvider>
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
