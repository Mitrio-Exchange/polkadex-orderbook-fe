import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RiFlashlightLine, RiArrowDownLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle } from "./_shared";
import { Card, Button, Select, Spinner } from "@/ui";
import { num } from "@/lib/format";
import { CHAIN } from "@/config/brand";

/**
 * New "Buy / Swap PDEX" onboarding entry point (feedback #4). Sources assets cross-chain
 * via Hyperbridge. Quote is illustrative here - wire to the routing/quote API when ready.
 */
const SOURCES: Record<string, { label: string; rate: number; chain: string }> = {
  USDC: { label: "USDC", rate: 2.85, chain: "Ethereum" },
  USDT: { label: "USDT", rate: 2.85, chain: "Ethereum" },
  DOT: { label: "DOT", rate: 1.6, chain: "Polkadot" },
};

export function Swap() {
  const navigate = useNavigate();
  const [from, setFrom] = useState("USDC");
  const [amount, setAmount] = useState("100");
  const [step, setStep] = useState<"form" | "pending" | "done">("form");

  const src = SOURCES[from];
  const out = useMemo(() => (parseFloat(amount || "0") / src.rate), [amount, src.rate]);

  async function swap() {
    setStep("pending");
    await new Promise((r) => setTimeout(r, 1600));
    setStep("done");
    toast.success("PDEX added to your account");
  }

  return (
    <Page className="max-w-md">
      <PageTitle title="Get PDEX" subtitle="Acquire PDEX cross-chain via Hyperbridge - no CEX required" />
      <Card className="p-5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-accent-2 bg-accent/10 border border-accent/30 rounded-full px-2.5 py-1 mb-4">
          <RiFlashlightLine className="w-3.5 h-3.5" /> Powered by Hyperbridge
        </div>

        {step === "form" && (
          <>
            <div className="bg-surface-2 border border-border rounded-xl p-4 mb-2">
              <div className="flex justify-between text-xs text-muted mb-2">
                <span>You pay</span>
                <span>{src.chain}</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={amount}
                  inputMode="decimal"
                  onChange={(e) => setAmount(e.target.value)}
                  className="bg-transparent text-2xl font-bold w-1/2 outline-none mono"
                />
                <Select value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto">
                  {Object.keys(SOURCES).map((k) => (
                    <option key={k} value={k}>{SOURCES[k].label}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="flex justify-center -my-1">
              <div className="w-9 h-9 rounded-lg bg-surface border border-border grid place-items-center text-accent-2">
                <RiArrowDownLine className="w-4 h-4" />
              </div>
            </div>
            <div className="bg-surface-2 border border-border rounded-xl p-4 mt-2 mb-4">
              <div className="flex justify-between text-xs text-muted mb-2">
                <span>You receive (est.)</span>
                <span>1 PDEX ≈ {src.rate} {from}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold mono">{num(out)}</span>
                <span className="flex items-center gap-2 font-bold bg-surface border border-border rounded-full px-3 py-1.5 text-sm">
                  <span className="w-4 h-4 rounded-full bg-accent" /> PDEX
                </span>
              </div>
            </div>
            <Button full size="lg" onClick={swap} disabled={!amount}>Review swap</Button>
          </>
        )}

        {step === "pending" && (
          <div className="flex flex-col items-center text-center py-8 gap-3">
            <Spinner />
            <div className="font-semibold">Bridging &amp; swapping…</div>
            <p className="text-sm text-muted">Routing via Hyperbridge to {CHAIN.name}</p>
          </div>
        )}

        {step === "done" && (
          <div className="flex flex-col items-center text-center py-6 gap-3">
            <div className="grid place-items-center w-14 h-14 rounded-full bg-up text-white text-2xl">✓</div>
            <div className="font-bold text-lg">{num(out)} PDEX in your account</div>
            <p className="text-sm text-muted">Funds are tradable now.</p>
            <div className="flex gap-2 w-full mt-1">
              <Button full variant="secondary" onClick={() => setStep("form")}>Buy more</Button>
              <Button full onClick={() => navigate("/trading/PDEXUSDT")}>Trade PDEX</Button>
            </div>
          </div>
        )}
      </Card>
    </Page>
  );
}
