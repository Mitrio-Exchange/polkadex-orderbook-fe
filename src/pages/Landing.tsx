import { Link, useNavigate } from "react-router-dom";
import { useMarkets } from "@orderbook/core/hooks";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { RiArrowRightUpLine, RiFlashlightLine, RiSwap3Line, RiShieldCheckLine } from "@remixicon/react";

import { Button, Card } from "@/ui";
import { num, pct } from "@/lib/format";
import { TourCard } from "@/components/onboarding/TourCard";
import { useTourFacts } from "@/lib/onboarding/useTourFacts";

export function Landing() {
  const navigate = useNavigate();
  const { onToogleConnectExtension } = useSettingsProvider();
  const { selectedAddresses } = useProfile();
  const { list } = useMarkets();
  const connected = !!selectedAddresses?.mainAddress;
  const featured = (list || []).slice(0, 4);
  const tourFacts = useTourFacts();

  return (
    <div className="flex-1">
      {/*
        The walk-through sits ABOVE the hero, because a first-time visitor's
        question is "what do I do" and the hero answers "what is this". It
        renders nothing once the three steps are done or the user dismisses it -
        unlike the design prototypes' help strip, which was gated on nothing and
        would have greeted a regular on their four-hundredth visit.
      */}
      <div className="max-w-[1280px] mx-auto px-4 pt-6">
        <TourCard facts={tourFacts} />
      </div>

      {/* hero */}
      <section className="max-w-[1280px] mx-auto px-4 pt-16 pb-10 text-center">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-accent-2 bg-accent/10 border border-accent/30 rounded-full px-3 py-1 mb-5">
          <RiFlashlightLine className="w-3.5 h-3.5" /> Self-custodial order-book DEX
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
          Trade like a CEX.<br />Own your keys like a DEX.
        </h1>
        <p className="text-muted max-w-xl mx-auto mt-4 text-base">
          Connect once and we set up your trading account for you. No funding-to-trading
          shuffle, and no pop-up on every order.
        </p>
        <div className="flex items-center justify-center gap-3 mt-7">
          {connected ? (
            <Button size="lg" onClick={() => navigate("/trading/PDEXUSDT")}>Start trading</Button>
          ) : (
            <Button size="lg" onClick={() => onToogleConnectExtension(true)}>Connect Wallet</Button>
          )}
          <Button size="lg" variant="secondary" onClick={() => navigate("/swap")}>Buy PDEX</Button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6 mt-8 text-sm text-muted">
          <span className="flex items-center gap-2"><RiShieldCheckLine className="w-4 h-4 text-up" /> Non-custodial</span>
          <span className="flex items-center gap-2"><RiSwap3Line className="w-4 h-4 text-accent-2" /> Cross-chain via Hyperbridge</span>
          <span className="flex items-center gap-2"><RiFlashlightLine className="w-4 h-4 text-accent-2" /> On-chain settlement</span>
        </div>
      </section>

      {/* featured markets */}
      <section className="max-w-[1280px] mx-auto px-4 pb-20">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold">Markets</h2>
          <Link to="/markets" className="text-sm text-accent-2 font-semibold flex items-center gap-1">
            View all <RiArrowRightUpLine className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {featured.length === 0 &&
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-4 h-24 animate-pulse" />
            ))}
          {featured.map((m: any) => (
            <Card
              key={m.id}
              className="p-4 cursor-pointer hover:border-accent transition"
              onClick={() => navigate(`/trading/${m.id}`)}
            >
              <div className="font-bold">{m.name}</div>
              <div className="text-lg font-bold mt-2">{num(m.last)}</div>
              <div className={`text-sm font-semibold ${m.price_change_percent_num >= 0 ? "text-up" : "text-down"}`}>
                {pct(m.price_change_percent_num)}
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
