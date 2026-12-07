/**
 * What a bridge actually costs, in tokens the user can hold.
 *
 * WHY THIS IS A MODULE AND NOT A ROW OF `<Row label="fee" />`
 *
 * A first bridge has up to three costs in THREE DIFFERENT TOKENS, paid from TWO
 * DIFFERENT WALLETS:
 *
 *   1. source-chain gas   - ETH, from the EVM wallet
 *   2. the relayer fee    - the bridged asset itself (USDC), out of the amount
 *   3. destination gas    - PDEX, from the Polkadex account
 *
 * The third is the one that ends first bridges. **You need PDEX to receive
 * tokens, and you have no PDEX, because receiving tokens is what you are trying
 * to do.** A fee denominated in a token you do not hold yet is not a number
 * problem, it is a comprehension problem, and no amount of decimal places
 * fixes it.
 *
 * So this module does two things a flat fee list cannot:
 *
 *   - It says WHO PAYS and IN WHAT for every cost, because "0.0012 USDC" and
 *     "~0.0004 ETH" being stacked in one column is what makes people think the
 *     app is charging them twice.
 *   - It distinguishes a cost we KNOW from one we CANNOT QUOTE YET, and never
 *     renders an unknown as zero. That is the same rule as never rendering a
 *     failed read as an empty list: silence that looks like a value is worse
 *     than an honest gap.
 *
 * Import-free. Currency formatting belongs to the caller (rule 2 -
 * `formatDisplay`), because `String(1e-8)` is "1e-8" and a fee is exactly the
 * size of number that hits that.
 */

import { BRIDGE } from "@/copy/bridge";
import { CHAIN } from "@/config/brand";


export type FeeCertainty = "known" | "quoted-at-signing";

export type FeeLine = {
  /** What this is, in words a person recognises. */
  label: string;
  /** Which token it comes out of. */
  token: string;
  /** Amount, or null when it cannot be quoted yet. */
  amount: number | null;
  certainty: FeeCertainty;
  /** Which wallet actually pays, so two wallets are not conflated. */
  payer: "source-wallet" | "from-the-amount" | "polkadex-account";
  /** One line, only where the label is not self-explanatory. */
  note?: string;
};

export type BridgeCostInput = {
  /** What the user typed. */
  amount: number;
  /** Ticker of the asset being bridged. */
  assetTicker: string;
  /** Native token of the source chain, e.g. "ETH". */
  sourceNativeTicker: string;
  /** Fraction, not a percentage: 0.0012 is 0.12%. */
  relayerFeeRate: number;
  /** PDEX the destination extrinsic needs. */
  minPdexForGas: number;
  /** What the user holds on Polkadex right now. */
  pdexBalance: number | null;
  /** Whether MM will auto-convert a slice of the deposit into gas. */
  autoGasEnabled: boolean;
};

export type GasReadiness =
  | { state: "unknown" }
  | { state: "has-gas" }
  | { state: "will-auto-convert"; needed: number }
  | { state: "needs-gas"; needed: number; shortfall: number; hasSome: boolean };

export type BridgeCosts = {
  lines: FeeLine[];
  /** Amount minus the fees taken out of it. Never negative. */
  youReceive: number;
  gas: GasReadiness;
  /** True when some cost could not be quoted, so totals are partial. */
  hasUnquotedCost: boolean;
};

const clampNonNegative = (n: number): number =>
  Number.isFinite(n) && n > 0 ? n : 0;

/**
 * Can this person pay the destination gas?
 *
 * An unread balance cannot establish whether this wallet can pay. A known
 * shortfall only leads to conversion advice when that feature is enabled.
 */
export const gasReadiness = (
  pdexBalance: number | null,
  minPdexForGas: number,
  autoGasEnabled: boolean
): GasReadiness => {
  const needed = clampNonNegative(minPdexForGas);
  if (needed === 0) return { state: "has-gas" };
  if (pdexBalance === null) return { state: "unknown" };
  const held = clampNonNegative(pdexBalance);

  if (held >= needed) return { state: "has-gas" };

  // Auto-conversion is only claimed when it is actually switched on. The design
  // prototype promised "no extra tap" unconditionally; promising a mechanism
  // that is not running is how a UI starts lying.
  if (autoGasEnabled) return { state: "will-auto-convert", needed };

  return { state: "needs-gas", needed, shortfall: needed - held, hasSome: held > 0 };
};

export const bridgeCosts = (input: BridgeCostInput): BridgeCosts => {
  const amount = clampNonNegative(input.amount);
  const rate = clampNonNegative(input.relayerFeeRate);
  const relayerFee = amount * rate;

  const gas = gasReadiness(
    input.pdexBalance,
    input.minPdexForGas,
    input.autoGasEnabled
  );

  const lines: FeeLine[] = [
    {
      label: "Network fee on " + input.sourceNativeTicker.toUpperCase(),
      token: input.sourceNativeTicker,
      // NOT zero. The wallet quotes this at signing time and we genuinely do
      // not know it here; showing 0 would be a number the user could act on,
      // and it would be wrong.
      amount: null,
      certainty: "quoted-at-signing",
      payer: "source-wallet",
      note: "Your wallet shows this before you approve.",
    },
    {
      label: `Bridge fee (${(rate * 100).toFixed(2)}%)`,
      token: input.assetTicker,
      amount: relayerFee,
      certainty: "known",
      payer: "from-the-amount",
    },
  ];

  // The PDEX line only appears when it is a cost the user has to think about.
  // Someone who already holds gas does not need a line item explaining a
  // problem they do not have.
  if (gas.state === "needs-gas" || gas.state === "will-auto-convert") {
    lines.push({
      label: `${CHAIN.name} network fee`,
      token: CHAIN.nativeSymbol,
      amount: gas.needed,
      certainty: "known",
      payer: "polkadex-account",
      note:
        gas.state === "will-auto-convert"
          ? `Taken from this deposit automatically - you do not need ${CHAIN.nativeSymbol} first.`
          : gas.hasSome
            ? BRIDGE.partialFee(CHAIN.nativeSymbol)
            : `${CHAIN.name} charges this in ${CHAIN.nativeSymbol}, and you do not hold any yet.`,
    });
  }

  return {
    lines,
    youReceive: clampNonNegative(amount - relayerFee),
    gas,
    hasUnquotedCost: lines.some((l) => l.amount === null),
  };
};

/**
 * The sentence to show when gas is the blocker.
 *
 * Written for someone who has never held a gas token. It names the problem, the
 * reason, and the way out - in that order, because a person who does not
 * understand the problem cannot evaluate the remedy.
 */
export const gasExplanation = (gas: GasReadiness, assetTicker: string): string | null => {
  switch (gas.state) {
    case "unknown":
      return BRIDGE.gasUnknown;
    case "has-gas":
      return null;

    case "will-auto-convert":
      return `${CHAIN.name} charges network fees in ${CHAIN.nativeSymbol}. You do not hold any yet, so a small slice of this deposit (about ${gas.needed} ${CHAIN.nativeSymbol} worth) is converted for you on arrival. Nothing to do.`;

    case "needs-gas":
      if (gas.hasSome) return BRIDGE.topUp(CHAIN.nativeSymbol, CHAIN.name);
      // NO FAUCET ON MAINNET. MM launches straight to mainnet with real tokens
      // only, so the remedy this used to name will not exist. Pointing a user
      // at a facility that is not there is worse than admitting the problem.
      //
      // And without the auto-swap this is a CLOSED LOOP, not an inconvenience:
      // you need PDEX to receive a bridged token, you cannot get PDEX without
      // bridging, and there is no third way in. The honest sentence says so and
      // names the only real exit - arrive holding some PDEX already.
      return `${CHAIN.name} charges network fees in ${CHAIN.nativeSymbol}, and you hold none. You need about ${gas.needed} ${CHAIN.nativeSymbol} before this ${assetTicker} can reach you - and bridging ${assetTicker} will not produce it. Bridge ${CHAIN.nativeSymbol} first, or send some to your ${CHAIN.name} address from an account that already holds it.`;
  }
};

/** Groups the lines by payer, so two wallets are never presented as one bill. */
export const groupByPayer = (
  lines: FeeLine[]
): { payer: FeeLine["payer"]; heading: string; lines: FeeLine[] }[] => {
  const headings: Record<FeeLine["payer"], string> = {
    "source-wallet": "Paid from your wallet",
    "from-the-amount": "Taken from the amount",
    "polkadex-account": `Paid on ${CHAIN.name}`,
  };

  const order: FeeLine["payer"][] = [
    "source-wallet",
    "from-the-amount",
    "polkadex-account",
  ];

  return order
    .map((payer) => ({
      payer,
      heading: headings[payer],
      lines: lines.filter((l) => l.payer === payer),
    }))
    .filter((g) => g.lines.length > 0);
};
