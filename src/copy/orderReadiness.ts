export const ORDER_READINESS = {
  title: "New trades",
  loading: "Checking if new trades are open...",
  checking: "Checking again...",
  open: "New trades were open at the last check.",
  paused: "New trades are paused. Check again in a moment.",
  stopped: "This exchange has stopped taking new trades. Check again later.",
  failed: "We could not check if new trades are open. Try the check again.",
  stale: "This check is old. Check again before you trade.",
  retry: "Check again",
  notSent: "Your trade was not sent. We could not check if new trades are open.",
  notSentPaused: "Your trade was not sent. New trades are paused.",
  notSentStopped: "Your trade was not sent. This exchange has stopped taking new trades.",
} as const;
