import { defaultConfig } from "@orderbook/core/config";
import { RiCoinLine, RiTrophyLine } from "@remixicon/react";

import { Page, PageTitle } from "./_shared";
import { Card, Badge, EmptyState } from "@/ui";

export function Rewards() {
  const enabled = !!defaultConfig.enableLmp;
  return (
    <Page>
      <PageTitle
        title="Rewards"
        subtitle="Liquidity-mining and trading rewards"
        right={<Badge tone={enabled ? "up" : "muted"}>{enabled ? "Live" : "Coming soon"}</Badge>}
      />
      {enabled ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card className="p-5">
            <RiCoinLine className="w-6 h-6 text-accent-2 mb-3" />
            <div className="text-sm text-muted">Your rewards</div>
            <div className="text-2xl font-bold mt-1 mono">- PDEX</div>
          </Card>
          <Card className="p-5">
            <RiTrophyLine className="w-6 h-6 text-accent-2 mb-3" />
            <div className="text-sm text-muted">Leaderboard rank</div>
            <div className="text-2xl font-bold mt-1">-</div>
          </Card>
          <Card className="p-5">
            <div className="text-sm text-muted">Current epoch</div>
            <div className="text-2xl font-bold mt-1">-</div>
          </Card>
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<RiCoinLine />}
            title="Rewards are not active on this network yet"
            desc="When liquidity-mining is enabled (ENABLE_LMP), market-maker and trader rewards appear here."
          />
        </Card>
      )}
    </Page>
  );
}
