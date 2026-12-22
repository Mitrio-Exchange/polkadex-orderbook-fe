import { CANCEL_RECOVERY } from "./cancelRecovery";

export const STOP_TRADE = {
  stop: "Stop trade",
  title: "Stop the rest of this trade?",
  confirm: "Stop the rest",
  back: "Keep waiting",
  note: "Coins already bought or sold stay as they are.",
  race: "Some may trade before the rest stops.",
  sending: "Asking the exchange to stop this trade...",
  stopped: "The exchange says the rest of this trade has stopped.",
  balance: "We have not checked your new balance.",
  unknown: "We could not tell if the trade stopped. Check your trades before trying again.",
  missing: "The exchange could not find a waiting trade with this number.",
  missingHelp: "It may have traded, stopped, or ended. Check your trades.",
  refused: "The exchange refused the stop request. Check this device or try again later.",
  unsent: "We did not send a stop request. Check the list and try again.",
  changed: "This list changed or is out of date. Go back and check it again.",
  savedReadFailed: `We did not send a stop request. Keep this site's data. Reload the page to read saved requests again.`,
  savedUnknown: `We could not tell if the trade stopped. Check ${CANCEL_RECOVERY.title} and your waiting trades before trying again.`,
  done: "Back to waiting trades",
  purpose: "stop the rest of this trade",
  source: "This is a report from the exchange, not proof from the network.",
} as const;
