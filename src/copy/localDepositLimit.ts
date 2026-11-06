export const LOCAL_DEPOSIT_LIMIT = {
  checking: "Checking how much of this coin you can move.",
  failed: "We could not check this coin's limit. Check again before moving coins.",
  retry: "Check coin limit again",
  assetFrozen: "This coin is frozen on this network. You cannot move it now.",
  accountFrozen: "This coin is locked in your wallet. You cannot move it now.",
  inactive: "This coin is being removed from the network. You cannot move it.",
  keep: (amount: string, coin: string) => `Your wallet must keep at least ${amount} ${coin}. This is separate from the network fee.`,
  tooMuch: (amount: string, coin: string) => `You can move up to ${amount} ${coin}. Choose a smaller amount or use Max.`,
  changed: "The amount you can move has changed. Check Max and try again.",
} as const;
