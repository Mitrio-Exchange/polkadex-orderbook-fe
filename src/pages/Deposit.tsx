import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useFunds, useDeposit, useWithdraw } from "@orderbook/core/hooks";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { RiFileCopyLine, RiInformationLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Segmented, Select, Input, Button, Field, Spinner } from "@/ui";
import { trunc, copy, num } from "@/lib/format";

export function Deposit() {
  const location = useLocation();
  const initial = location.pathname.includes("withdraw") ? "withdraw" : "deposit";
  return (
    <Page className="max-w-xl">
      <PageTitle title="Add money" subtitle="Top up your tradable balance - add or withdraw any time" />
      <ConnectGate label="Connect to deposit funds">
        <DepositCard initial={initial} />
      </ConnectGate>
    </Page>
  );
}

function DepositCard({ initial }: { initial: string }) {
  const [mode, setMode] = useState(initial);
  const { selectedAddresses } = useProfile();
  const { selectedWallet } = useConnectWalletProvider() as any;
  const { balances } = useFunds() as any;
  const deposit = useDeposit();
  const withdraw = useWithdraw();
  // WITHDRAW ONLY. `useWithdraw` throws "Please unlock your account first" when
  // the trading keypair is locked; `useDeposit` has no such throw because it
  // signs with the extension wallet. Gating both would show a password prompt
  // to someone depositing, for a key that write never touches.
  const gate = useSigningGate();

  const assets = useMemo(
    () => (balances || []).filter((b: any) => b?.asset).map((b: any) => b.asset),
    [balances]
  );
  const [assetId, setAssetId] = useState<string>("");
  const [amount, setAmount] = useState("");
  const asset = assets.find((a: any) => String(a.id) === String(assetId)) || assets[0];

  async function submit() {
    if (!asset || !amount) return;

    if (mode === "deposit") {
      try {
        await deposit.mutateAsync({
          asset: asset.id,
          amount,
          account: selectedWallet,
        });
        setAmount("");
      } catch {
        /* surfaced via provider toast */
      }
      return;
    }

    // Held and resumed if the trading account is locked, so the user gets the
    // withdrawal they asked for rather than a password box and a dead end. The
    // amount is captured in this closure, so a resumed withdraw sends the value
    // that was on screen when they clicked.
    await gate.run(async () => {
      try {
        await withdraw.mutateAsync({ asset: asset.id, amount });
        setAmount("");
      } catch {
        /* surfaced via provider toast */
      }
    });
  }

  const loading = deposit.loading || withdraw.loading;

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <Segmented
          value={mode}
          onChange={setMode}
          items={[
            { value: "deposit", label: "Deposit" },
            { value: "withdraw", label: "Withdraw" },
          ]}
          className="mb-5"
        />
        <Field label="Asset">
          <Select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            {assets.map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.ticker || a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Amount"
          hint={
            asset
              ? `Tradable: ${num(
                  balances?.find((b: any) => b.asset?.id === asset.id)?.free,
                  6
                )} ${asset.ticker || ""}`
              : undefined
          }
        >
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        </Field>
        <Button full size="lg" onClick={submit} disabled={loading || !amount}>
          {loading ? <Spinner className="w-4 h-4" /> : mode === "deposit" ? "Deposit to trading balance" : "Withdraw to wallet"}
        </Button>
        {gate.blocked && (
          <p role="alert" className="text-xs text-down mt-2">
            {gate.blocked}
          </p>
        )}
        <UnlockModal
          open={gate.unlockFor !== null}
          account={gate.pair}
          purpose="withdraw to your wallet"
          onClose={gate.onDismiss}
          onUnlocked={gate.onUnlocked}
        />
        <p className="text-xs text-muted mt-3 flex gap-2">
          <RiInformationLine className="w-4 h-4 shrink-0" />
          {mode === "deposit"
            ? "Moves funds from your connected wallet into your tradable balance. Arrives ready to trade."
            : "Moves funds from your tradable balance back to your on-chain wallet."}
        </p>
      </Card>

      {/* CEX-style receive: your Polkadex address */}
      <Card className="p-5">
        <div className="text-sm font-semibold mb-1">Receive from elsewhere</div>
        <p className="text-xs text-muted mb-3">
          Send Polkadex-network assets to your address below, then deposit them above.
        </p>
        <div className="flex items-center gap-2 bg-surface-2 border border-border rounded-xl px-3 py-3">
          <span className="mono text-xs flex-1 break-all">{selectedAddresses?.mainAddress || "-"}</span>
          <button
            className="text-muted hover:text-text"
            onClick={async () =>
              (await copy(selectedAddresses?.mainAddress || "")) && toast.success("Address copied")
            }
          >
            <RiFileCopyLine className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted mt-2">{trunc(selectedAddresses?.mainAddress, 10, 10)}</p>
      </Card>
    </div>
  );
}
