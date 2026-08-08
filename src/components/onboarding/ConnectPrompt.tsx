import { useProfile } from "@orderbook/core/providers/user/profile";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";

import { Button } from "@/ui";

/**
 * The way in, for someone who is not connected.
 *
 * WHY THIS IS SEPARATE FROM THE WALK-THROUGH
 * The tour card was carrying two jobs: explaining the product, and being the
 * only prominent place to connect. Dismissing it - which a user is invited to
 * do, and should be able to do - removed the way in along with the explanation.
 * Reported as "the connect wallet initial prompt is missing", and that is
 * exactly what it was.
 *
 * So: the tour teaches and can be dismissed. This is an ACTION and cannot,
 * because a person who has dismissed an explanation has not said they no longer
 * want an account.
 *
 * It is not the ungated help strip from the prototypes either. That was
 * permanent EXPLANATORY TEXT with no way to close it; this is a single button
 * that disappears the moment it is used, because it renders nothing at all once
 * a wallet is connected.
 */
export function ConnectPrompt({ className }: { className?: string }) {
  const { selectedAddresses } = useProfile();
  const { onToogleConnectExtension } = useSettingsProvider();

  if (selectedAddresses?.mainAddress) return null;

  return (
    <div
      className={
        className ??
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-4 py-3"
      }
    >
      <p className="text-sm text-muted">
        Connect a wallet to see your balances and place orders. Prices below are
        live either way.
      </p>
      <Button size="sm" onClick={() => onToogleConnectExtension(true)}>
        Connect wallet
      </Button>
    </div>
  );
}
