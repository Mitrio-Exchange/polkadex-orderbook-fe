import { TERMS, inSentence } from "./terms";

export const FILL_REPORT = {
  amountUnknown: (coin: string) => `Some ${coin} traded. We could not read how much.`,
  traded: (amount: string, base: string, quote: string) => `${amount} ${base} traded in ${base}/${quote}.`,
  partial: (amount: string, total: string, base: string, quote: string) =>
    `${amount} of ${total} ${base} traded in ${base}/${quote}.`,
  waiting: (amount: string, coin: string) => `The last ${amount} ${coin} is still ${inSentence(TERMS.waiting)}.`,
  cancelled: (amount: string, coin: string) => `The last ${amount} ${coin} was cancelled.`,
  update: "trade update",
} as const;
