export const ORDER_READINESS = {
  title: "New trades",
  loading: "Checking if new trades are open...",
  checking: "Checking again...",
  open: "New trades were open at the last check.",
  /* Every cause of a pause leaves stops open, a revoked record included (venue api.md §13). */
  paused: "New trades are paused for now. You can still stop trades that wait.",
  /* A full stop closes stops and sends too, so none of them is offered here. */
  stopped: "This exchange has stopped. New trades, stops and sends are closed. Check again later.",
  halted: "This exchange has stopped. The network shows it too. You cannot trade now.",
  failed: "We could not check if new trades are open. Try the check again.",
  stale: "This check is old. Check again before you trade.",
  retry: "Check again",
  notSent: "Your trade was not sent. We could not check if new trades are open.",
  notSentHalted: "Your trade was not sent. This exchange has stopped. The network shows it too.",
  notSentPaused: "Your trade was not sent. New trades are paused.",
  notSentStopped: "Your trade was not sent. This exchange has stopped taking new trades.",
} as const;
