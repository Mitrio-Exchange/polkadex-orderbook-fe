import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { balanceText } from "./exactCapacity";
import { exactFundingAmount } from "./fundingDraft";

export type WalletRemainderInput = {
  isNative: boolean; amount: string; decimals: number | undefined; balance: unknown;
  nativeBalance: unknown; nativeDecimals: number | undefined; fee: unknown;
};
export type WalletRemainderEstimate = { asset: string | null; native: string | null };

function units(value: unknown, decimals: number | undefined): bigint | null {
  if (decimals === undefined || !Number.isSafeInteger(decimals) || decimals < 0 || decimals > 38) return null;
  const text = balanceText(value);
  const n = text === null ? null : textUnits(text, decimals);
  return n !== null && n < (1n << 128n) ? n : null;
}

function remaining(balance: bigint | null, cost: bigint | null, decimals: number | undefined): string | null {
  return balance !== null && cost !== null && decimals !== undefined && balance >= cost
    ? unitsText(balance - cost, decimals) : null;
}

// A projection from the shown chain balances and the exact entered-call fee.
// The keep-alive reserve is retained money, not a second cost to subtract.
// Neither an unread fee nor a negative result may become a displayed zero.
export function walletRemainder(input: WalletRemainderInput): WalletRemainderEstimate | null {
  if (!exactFundingAmount(input.amount, input.decimals) ||
    input.isNative && input.decimals !== input.nativeDecimals) return null;
  const amount = units(input.amount, input.decimals)!;
  const balance = units(input.balance, input.decimals);
  const fee = units(input.fee, input.nativeDecimals);
  if (input.isNative) {
    const left = remaining(balance, fee === null ? null : amount + fee, input.decimals);
    return { asset: left, native: left };
  }
  return {
    asset: remaining(balance, amount, input.decimals),
    native: remaining(units(input.nativeBalance, input.nativeDecimals), fee, input.nativeDecimals),
  };
}
