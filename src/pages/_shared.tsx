import { PropsWithChildren, ReactNode } from "react";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { Button, EmptyState, cn } from "@/ui";

export function Page({ children, className }: PropsWithChildren<{ className?: string }>) {
  return <div className={cn("flex-1 w-full max-w-[1280px] mx-auto px-4 py-6", className)}>{children}</div>;
}

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-5 flex-wrap">
      <div>
        <h1 className="text-xl font-bold">{title}</h1>
        {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

/** Renders children only when a wallet is connected; otherwise a connect CTA. */
export function ConnectGate({ children, label = "Connect your wallet to continue" }: PropsWithChildren<{ label?: string }>) {
  const { selectedAddresses } = useProfile();
  const { onToogleConnectExtension } = useSettingsProvider();
  if (selectedAddresses?.mainAddress) return <>{children}</>;
  return (
    <EmptyState
      title={label}
      desc="Your account, balances and trading history appear here once connected."
      action={<Button onClick={() => onToogleConnectExtension(true)}>Connect Wallet</Button>}
    />
  );
}
