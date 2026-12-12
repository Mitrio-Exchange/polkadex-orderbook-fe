const quantity = (value: string, ticker?: string) => ticker ? `${value} ${ticker}` : value;

export const AMOUNT_INPUT = {
  amount: {
    format: "Enter the amount in digits, like 0.5. Use a dot for decimals.",
    zero: "The amount must be greater than zero.",
  },
  price: {
    format: "Enter the price in digits, like 0.5. Use a dot for decimals.",
    zero: "The price must be greater than zero.",
  },
  minimum: (value: string, ticker?: string) =>
    `The smallest amount is ${quantity(value, ticker)}. Enter that amount or a larger one.`,
  balance: (value: string, ticker?: string) =>
    `You have ${quantity(value, ticker)}. Enter a smaller amount.`,
  empty: (value: string, ticker?: string) =>
    `You have ${quantity(value, ticker)}. Check your balance before you continue.`,
} as const;
