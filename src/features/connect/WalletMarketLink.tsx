import { useState } from "react";
import { CONNECT_WALLET as C } from "@/copy/connectWallet";
import { copy } from "@/lib/format";
import { useWalletMarketHref } from "@/lib/routes/useWalletMarketHref";
import { Button } from "@/ui";

export function WalletMarketLink({ market }: { market: string }) {
  const href = useWalletMarketHref(market);
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "failed">("idle");

  async function copyMarket() {
    if (status === "copying") return;
    setStatus("copying");
    setStatus(await copy(href) ? "copied" : "failed");
  }

  return <div className="flex flex-col items-start gap-2">
    <a href={href} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center text-text underline trade-focus">{C.marketLink}</a>
    <Button type="button" className="min-h-11 max-w-full px-[16px]" variant="secondary" aria-disabled={status === "copying"} onClick={copyMarket}>
      {C.copyMarket}
    </Button>
    {status === "copied" && <p role="status">{C.marketCopied}</p>}
    {status === "failed" && <p role="status">{C.copyMarketByHand}</p>}
  </div>;
}
