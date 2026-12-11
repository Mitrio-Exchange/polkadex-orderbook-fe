import { useState } from "react";
import { useHref } from "react-router-dom";
import { CONNECT_WALLET as C } from "@/copy/connectWallet";
import { copy } from "@/lib/format";
import { TRADE } from "@/lib/routes/wallet";
import { Button } from "@/ui";

export function WalletMarketLink({ market }: { market: string }) {
  const route = useHref(TRADE.buy(market));
  const url = new URL(route, window.location.href);
  // A hash route needs the hosted file path, but only its fragment carries the market.
  const href = url.origin + url.pathname + (url.hash || url.search);
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "failed">("idle");

  async function copyMarket() {
    setStatus("copying");
    setStatus(await copy(href) ? "copied" : "failed");
  }

  return <div className="flex flex-col items-start gap-2">
    <a href={href} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center text-accent-2 underline">{C.marketLink}</a>
    <Button type="button" className="min-h-11" variant="secondary" disabled={status === "copying"} onClick={copyMarket}>
      {C.copyMarket}
    </Button>
    {status === "copied" && <p role="status">{C.marketCopied}</p>}
    {status === "failed" && <p role="status">{C.copyMarketByHand}</p>}
  </div>;
}
