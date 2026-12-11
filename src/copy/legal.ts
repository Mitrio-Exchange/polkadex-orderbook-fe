import { TERMS } from "./terms";

export const LEGAL_COPY = {
  title: "Legal",
  loading: "Opening the page.",
  updated: (date: string) => `Last updated ${date}.`,
  mainnet: "On mainnet, you trade real coins. A device can trade within its limits until its access ends. Your wallet controls sends and can remove the device's access.",
  diagnostics: "On mainnet, sites can turn on error reports. Each sends the error type, time and report ID. There is no replay on mainnet. The report leaves out wallet addresses, page links and text you type.",
  testDiagnostics: "On testnet, sites can turn on masked replay when an error occurs. Site settings can also sample other visits. In a replay, all text is hidden. All form inputs are hidden and images and media are hidden.",
  accessPrivacy: "The mainnet check asks if you meet the rules. Your answer stays on this page and clears when you reload. This check does not ask for your address or track your location.",
  signUp: "You do not need to register. This app does not ask for proof of who you are. You use your wallet to connect.",
  support: "In Help, review the details before you copy them. You choose whether to share them.",
  programs: "US sanctions programs",
  lists: "Search sanctions lists",
  accessTitle: "Who can use mainnet?",
  accessRules: [
    "Use this service only where the law allows it.",
    "Do not use it if trade or financial sanctions apply to you. This includes anyone on a list of barred parties.",
    "Some US sanctions cover a whole country or a region within one. Citizens and residents of such places cannot use this service. The same rule applies to a firm formed there.",
    "Do not act on behalf of someone barred by these rules. Do not use a VPN to get around them.",
  ],
  confirm: "I meet these rules",
  decline: "I cannot confirm",
  declined: "We cannot open this site for live trades unless you meet these rules.",
};

export const TRADING_RISKS = {
  title: "Trading risks",
  summary: "Before you use real coins, check what can happen to a trade or a transfer.",
  sections: [
    { heading: "Prices and waiting trades", body: [
      "Prices can move while you review a trade. Only part of a trade may go through. A trade with a price limit can wait or end without trading.",
      `A lost reply can leave you unsure if a trade went through. Check ${TERMS.history} before you try again.`,
    ] },
    { heading: "Fees and transfers", body: [
      "Check the coin, amount, fee and wallet before you send. A network can charge a fee even if a request fails. A send can take time to reach your wallet.",
    ] },
    { heading: "Who can use your device", body: [
      "A script on this site can use the trading key within its limits. Your wallet controls sends. Keep a backup file and its password. Remove the device's access from your wallet if you lose it.",
    ] },
    { heading: "When you use a bridge", body: [
      "A bridge uses more than one network. Check the route and fees on both sides. A send on the first network can finish before coins arrive on the second.",
      "Trading may stop during an outage. Check Help for the steps to take coins out directly.",
    ] },
  ],
};
