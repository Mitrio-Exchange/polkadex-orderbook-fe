const refresh = "Read saved requests again";
const check = "Check this trade";
const done = "Close saved result";
const readFailed = "We could not read saved stop requests. No new stop can be sent.";
const storage = "We could not save this stop request. We did not send it.";

export const CANCEL_RECOVERY = {
  title: "Saved stop requests",
  pending: "We still do not know if this stop request worked.",
  blocked: "This trade has a saved stop request. Check it below before any new stop.",
  already: "This trade has a saved stop receipt. Check your waiting trades again.",
  readFailed,
  readRecovery: `${readFailed} Select ${refresh} to try again.`,
  storage,
  storageHelp: `${storage} Check that this site can use browser storage. Keep this site's data.`,
  storageAfterSend: "We could not save the reply. Your stop may have reached the trading service. Check this trade before trying again.",
  changed: "This saved stop request changed. Read it again.",
  full: "Saved stop requests are full. Read and close known results before a new stop.",
  noLocks: "This browser cannot guard stop requests across tabs. Use a browser with this support.",
  otherTab: "A stop request is in use in another tab. Wait, then read it again.",
  check,
  checking: "Checking this trade...",
  checkFailed: `We could not check this trade. The saved request stays here. Select ${check} to try again.`,
  refresh,
  done,
  closing: "Closing saved result...",
  closeFailed: `We could not close this result. Select ${done} to try again.`,
  unlock: "check a saved stop request",
  scope: "Saved in this browser on this site, for this wallet and trading network.",
  keep: "Keep this site's data. Another site or browser will not have these saved requests.",
  bounded: "This check reads recent trades only. Missing rows do not prove a stop.",
  noRetry: "This check never sends the stop again.",
  source: "Saved replies and new reports come from your trading service. They are not proof from the network.",
  checked: "Last check",
  allow: "Allow a new stop",
  allowHelp: "The trade still waits, so the first request has not stopped it. If that request still arrives, it can only stop this same trade.",
  close: "Close this request",
  closeHelp: "This trade is no longer in your list of waiting trades. There is nothing left to stop.",
  settling: "Checking this trade once more...",
  cannotSettle: "This request cannot be settled here yet. It stays saved. Check it again later.",
  settleFailed: `We could not check this trade once more. The saved request stays here. Select ${check} to try again.`,
  reports: {
    waiting: "The report still lists the trade as waiting. We do not know if the stop worked.",
    filled: "The report says all coins traded. This does not prove the stop request worked.",
    closed: "The report says the trade closed. It does not say why.",
    unknown: "This read did not show if the stop worked. It stays unresolved.",
  },
} as const;
