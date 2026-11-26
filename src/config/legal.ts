import { BRAND, CHAIN } from "@/config/brand";

/**
 * Interim terms and privacy copy, written to be TRUE rather than to be
 * boilerplate.
 *
 * WHAT THIS IS AND IS NOT. It is plain-language interim copy so the pages are
 * not empty and so a user can find out what this product does with their data
 * before counsel-approved text exists. It is NOT a lawyer's work and does not
 * pretend to be: `LEGAL_INTERIM` is true, every page says so at the top, and a
 * test fails if the banner is ever rendered without that being stated.
 *
 * WHY THE PRIVACY SECTION IS WORTH HAVING EVEN SO. Most of it is a factual
 * description of this codebase, which I can write accurately and which a
 * generic template would get wrong in both directions. Specifically:
 *
 *   - Sentry loads only when a DSN is configured, and its replays are fully
 *     masked (`lib/sentryReplayPolicy.ts`: maskAllText, maskAllInputs,
 *     blockAllMedia, all true and asserted).
 *   - Session replay is sampled at 0 by default, so a session where nothing
 *     went wrong is not recorded at all.
 *   - No analytics script is loaded. `GA_MEASUREMENT_ID` is declared in the env
 *     allowlist and nothing reads it.
 *   - The trading key sits in this browser's storage and is never transmitted.
 *
 * Any of those could change. If one does, this file is wrong and should be
 * changed in the same commit - which is the reason the copy lives beside the
 * code rather than in a CMS.
 *
 * WHEN THE REAL TEXT ARRIVES. Replace the `sections` arrays, set
 * `LEGAL_INTERIM` to false, and update `LEGAL_UPDATED`. The banner disappears
 * on its own. Nothing else needs touching.
 */

/** True while this copy is a stand-in. Drives the banner on every legal page. */
export const LEGAL_INTERIM = true;

/**
 * When this copy was last written, as an ISO date.
 *
 * A legal page with no date is unusable: a reader cannot tell whether they are
 * looking at the version they agreed to. Hardcoded rather than a build stamp,
 * because it must change when the TEXT changes, not when the app is rebuilt.
 */
export const LEGAL_UPDATED = "2026-11-25";

export const INTERIM_NOTICE =
  "This is plain-language interim wording, not a final legal agreement. It " +
  "describes how the product actually works today and is being replaced by " +
  "counsel-reviewed text. Where it is unclear or incomplete, ask before relying on it.";

export type LegalSection = { heading: string; body: string[] };

export type LegalDocument = {
  title: string;
  /** One sentence saying what the reader will find, so they can skip it. */
  summary: string;
  sections: LegalSection[];
};

export const TERMS: LegalDocument = {
  title: "Terms of use",
  summary: `What ${BRAND.name} is, what it does not do, and what stays your responsibility.`,
  sections: [
    {
      heading: "This is an interface, not a broker",
      body: [
        `${BRAND.name} is a front end for an order book that settles on ${CHAIN.name}. ` +
          `Orders are matched by the exchange's own engine and settled on chain.`,
        `We do not take custody of your funds, hold them on your behalf, or act as ` +
          `counterparty to your trades. There is no account with us to open or close.`,
      ],
    },
    {
      heading: "Your keys are yours, and that cuts both ways",
      body: [
        `Your funding account is your own wallet, controlled by your browser extension. ` +
          `Your trading account is a separate key that is generated in, and stays in, ` +
          `the browser you created it in.`,
        `We cannot recover that key. If you clear your browser data without a backup, ` +
          `the key is gone. Your funds are not: they belong to the funding account. But ` +
          `orders already placed by that trading account can only be cancelled from a ` +
          `browser that still holds its key, so keep a backup.`,
      ],
    },
    {
      heading: "Nothing here is advice",
      body: [
        `No part of this interface is investment, tax or legal advice, and nothing in ` +
          `it is a recommendation to buy or sell anything. Prices, charts and market ` +
          `data are provided as they are received and may be delayed, incomplete or wrong.`,
      ],
    },
    {
      heading: "Test networks carry no value",
      body: [
        `On a test network, every token is a test token. It has no monetary value, it ` +
          `cannot be exchanged for anything, and balances may be reset without notice ` +
          `when the network is redeployed.`,
      ],
    },
    {
      heading: "The risks you are accepting",
      body: [
        `Trading carries risk of loss. An order may not fill, may fill partially, or ` +
          `may fill at a worse price than you expected if the market moves.`,
        `On-chain systems can fail in ways a traditional venue cannot: a runtime ` +
          `upgrade, a bridge outage, a congested network or a bug can delay or prevent ` +
          `a transaction. Network fees are payable in ${CHAIN.nativeSymbol} and are not ` +
          `refundable, including on a transaction that ultimately fails.`,
      ],
    },
    {
      heading: "Availability",
      body: [
        `This service is provided as it is, with no guarantee of uptime. It will be ` +
          `taken down for maintenance, sometimes without warning, and features may be ` +
          `added, changed or withdrawn.`,
      ],
    },
    {
      heading: "Where you are is your responsibility",
      body: [
        `You are responsible for complying with the laws that apply to you, including ` +
          `any restriction in your country on using a service of this kind. Do not use ` +
          `it if doing so would breach those laws.`,
      ],
    },
  ],
};

export const PRIVACY: LegalDocument = {
  title: "Privacy",
  summary:
    "What this app stores, what it sends anywhere, and what it never asks for. " +
    "Most of the answer is: less than you would expect.",
  sections: [
    {
      heading: "We do not ask who you are",
      body: [
        `There is no sign-up, no email address, no password and no identity check. ` +
          `You connect a wallet and use the exchange. We hold no profile about you ` +
          `because there is nothing to hold one against.`,
      ],
    },
    {
      heading: "Your addresses are public by design",
      body: [
        `Everything that settles on chain - your addresses, your balances, your ` +
          `trades - is recorded on a public ledger that anyone can read, with or ` +
          `without this app. That is a property of the network, not data we collect, ` +
          `and we cannot make it private.`,
      ],
    },
    {
      heading: "What stays in your browser",
      body: [
        `Your trading key, kept with no password: any script running on this site ` +
          `could use it to trade within its limits, but it can never send funds out. ` +
          `Also your preferences (theme, favourite markets, panel layout, the network ` +
          `you last used), and whether you have seen the first-run tour. All of it is ` +
          `held in your browser's own storage.`,
        `None of it is transmitted to us. Clearing your browser data removes all of ` +
          `it, including the key - see the terms on keeping a backup.`,
      ],
    },
    {
      heading: "Error reports, when they are switched on",
      body: [
        `When an error-reporting endpoint is configured for a deployment, crashes are ` +
          `sent to Sentry so they can be fixed. Reports carry the error, the page it ` +
          `happened on and browser details.`,
        `Session replay is fully masked: all text is hidden, all form inputs are ` +
          `hidden, and all images and media are blocked, so a replay shows the shape ` +
          `of a page and not its contents. Ordinary sessions are not recorded at all - ` +
          `recording is sampled at zero and only turned on around an error.`,
      ],
    },
    {
      heading: "No advertising, and no analytics loaded",
      body: [
        `There are no advertising networks, no tracking pixels, no third-party ` +
          `cookies, and nothing is sold or shared with data brokers.`,
        `No analytics script is loaded by this app. If that changes, this page changes ` +
          `with it in the same release.`,
      ],
    },
    {
      heading: "What we cannot see, and what we cannot hide",
      body: [
        `Like any website, the server that delivers this app and the network you reach ` +
          `it over can see your IP address. Your wallet extension, your RPC provider ` +
          `and any bridge you use are separate services with their own policies.`,
      ],
    },
    {
      heading: "Questions",
      body: [
        `If you want to know what is held about you, the honest answer is almost ` +
          `certainly nothing. If you think that is wrong, ask, and we will check.`,
      ],
    },
  ],
};

export const LEGAL_DOCS = { terms: TERMS, privacy: PRIVACY } as const;
