import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";

import { BRAND, CHAIN } from "@/config/brand";
import { ALWAYS_REACHABLE } from "@/lib/maintenance";
import { LEGAL, LEGAL_ROUTES } from "@/lib/routes/legal";
import { REPLAY_POLICY } from "@/lib/sentryReplayPolicy";
import {
  LEGAL_DOCS,
  LEGAL_INTERIM,
  LEGAL_UPDATED,
  INTERIM_NOTICE,
  TERMS,
  PRIVACY,
} from "./legal";

/*
 * Interim legal copy, so the tests are mostly about HONESTY rather than format.
 *
 * Two kinds of lie are possible here and both are worth a test. The first is
 * presenting provisional wording as final. The second is subtler and more
 * likely: the privacy text makes factual claims about this codebase, and a
 * later change to the telemetry would make those claims false while every page
 * kept rendering perfectly.
 */

const DOCS = Object.values(LEGAL_DOCS);

describe("the interim status is stated, not implied", () => {
  it("has a notice to show while the copy is provisional", () => {
    expect(LEGAL_INTERIM).toBe(true);
    expect(INTERIM_NOTICE).toMatch(/interim/i);
    // It must say what it is NOT, since that is the whole point.
    expect(INTERIM_NOTICE).toMatch(/not a final legal agreement/i);
  });

  /*
    Review of sprint 4: the privacy text changed and its date did not. The date
    is pinned to a fingerprint of both documents, so a wording change fails here
    until LEGAL_UPDATED and this pair are updated together.
  */
  it("changes its date whenever its words change", () => {
    const WORDS_AS_OF = {
      updated: "2026-12-24",
      sha256: "34d1f54076d7201729cb40fb4b7e9315ff65eeec7f446dbabfe866848b5401c5",
    };
    expect(createHash("sha256").update(JSON.stringify(LEGAL_DOCS)).digest("hex")).toBe(WORDS_AS_OF.sha256);
    expect(LEGAL_UPDATED).toBe(WORDS_AS_OF.updated);
  });

  it("carries a date, so a reader can tell which version they have", () => {
    // A legal page with no date is unusable: there is no way to know whether
    // this is the text you agreed to.
    expect(LEGAL_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(Date.parse(LEGAL_UPDATED))).toBe(false);
  });
});

describe("the legal documents are actually written", () => {
  it("has a title, a summary and sections for each", () => {
    expect(DOCS).toHaveLength(3);
    for (const doc of DOCS) {
      expect(doc.title.length).toBeGreaterThan(0);
      expect(doc.summary.length).toBeGreaterThan(0);
      expect(doc.sections.length).toBeGreaterThan(3);
    }
  });

  it("has no empty section and no empty paragraph", () => {
    for (const doc of DOCS) {
      for (const section of doc.sections) {
        expect(section.heading.trim().length).toBeGreaterThan(0);
        expect(section.body.length).toBeGreaterThan(0);
        for (const paragraph of section.body) {
          expect(paragraph.trim().length).toBeGreaterThan(20);
        }
      }
    }
  });

  it("contains no unfilled placeholder", () => {
    /*
      The failure this prevents is a legal page shipping with "TBD" or a
      template's "[COMPANY NAME]" in it - which is worse than an empty page,
      because it looks finished. Same reasoning as making the brand HTML plugin
      throw on an unreplaced token.
    */
    const text = JSON.stringify(DOCS);
    for (const marker of ["TODO", "TBD", "FIXME", "XXX", "lorem", "[insert", "[company", "{{"]) {
      expect(text.toLowerCase()).not.toContain(marker.toLowerCase());
    }
  });

  it("names the product and the chain from config, not as literals", () => {
    const text = JSON.stringify(DOCS);
    expect(text).toContain(BRAND.name);
    expect(text).toContain(CHAIN.name);
    // Fees are charged in the native token, named by its DISPLAY symbol.
    expect(text).toContain(CHAIN.nativeSymbol);
  });
});

describe("the terms say the things that are specific to this product", () => {
  const text = JSON.stringify(TERMS).toLowerCase();

  it("states that we take no custody", () => {
    // The single most important sentence for a self-custodial venue, and the
    // one a generic template would get exactly backwards.
    expect(text).toMatch(/do not take custody/);
    expect(text).toMatch(/not.*counterparty|counterparty to your trades/);
  });

  it("states the key locality, which is a real reported failure", () => {
    /*
      Learnings 6.1 and 6.2: the account is registered on chain and the key
      exists in one browser. Users lost access and reported it as a bug. The
      terms have to say it plainly, including that funds are NOT lost with it.
    */
    expect(text).toMatch(/cannot recover/);
    expect(text).toMatch(/browser/);
    expect(text).toMatch(/backup/);
  });

  it("says test tokens have no value", () => {
    expect(text).toMatch(/no monetary value/);
    expect(text).toMatch(/reset/);
  });

  it("says fees are not refunded on a failed transaction", () => {
    // The thing people are angriest about, so it should not be a surprise.
    expect(text).toMatch(/not.{0,20}refundable/);
  });

  it("does not claim to be advice", () => {
    expect(text).toMatch(/not.{0,40}advice/);
  });
});

describe("the privacy claims match what the code actually does", () => {
  const text = JSON.stringify(PRIVACY).toLowerCase();

  it("does not call the trading key encrypted: it is kept with no password unless the person locks it (decision K1)", () => {
    /*
      Sprint 4 (story D1). Setup and import store the device key with an empty
      password (review 2026-11-18, 3.2 S1), so "your encrypted trading key" was
      a promise the code does not keep. docs/ARCHITECTURE.md section 7.
    */
    expect(text).not.toMatch(/encrypted trading key/);
    // Positive twin: the page still says where the key is and that it has no password.
    expect(text).toMatch(/your trading key, kept with no password unless you lock it/);
    expect(text).toMatch(/this site never receives it/);
  });

  it("says replays are fully masked, and they are", () => {
    /*
      THE TEST THAT MATTERS MOST HERE. This page tells users that session
      replays hide all text, all inputs and all media. If someone later relaxes
      one of those flags for debugging, the page becomes a false statement about
      privacy while still rendering perfectly. So the claim is pinned to the
      policy object the SDK is actually handed.
    */
    expect(text).toMatch(/all text is hidden/);
    expect(text).toMatch(/all form inputs are.{0,10}hidden/);
    expect(text).toMatch(/media are (?:blocked|hidden)/);

    expect(REPLAY_POLICY.maskAllText).toBe(true);
    expect(REPLAY_POLICY.maskAllInputs).toBe(true);
    expect(REPLAY_POLICY.blockAllMedia).toBe(true);
  });

  it("says no analytics script is loaded", () => {
    expect(text).toMatch(/no analytics script is loaded/);
  });

  it("says there is no sign-up and no identity check", () => {
    expect(text).toMatch(/no sign-up|do not need to register/);
    expect(text).toMatch(/no identity check|does not ask for proof of who you are/);
  });

  it("says browser storage holds the key and that it is not transmitted", () => {
    expect(text).toMatch(/browser/);
    // It pinned "encrypted trading key", a claim the empty-password key did not keep. Sprint 4
    // pins the true wording in the test above instead.
    expect(text).toMatch(/your trading key/);
    // Negation then the verb, tolerant of "none of it is", "not" and "never",
    // because the sentence should be rewritable without failing this - but not
    // rewritable into dropping the claim.
    expect(text).toMatch(/(none|not|never)[^.]{0,40}transmitted/);
  });

  it("does not promise on-chain privacy it cannot deliver", () => {
    // Addresses and trades are public by construction. A privacy policy that
    // implies otherwise is the most damaging thing this page could say.
    expect(text).toMatch(/public ledger/);
    expect(text).toMatch(/cannot make it private/);
  });
});

describe("the legal routes and the maintenance allowlist agree", () => {
  it("is the same set, from the same source", () => {
    /*
      THE HOLE THIS CLOSES. The maintenance allowlist was written a commit
      before these pages existed and named three paths that resolved to nothing.
      Both now read routes/legal.ts, and this asserts it - so adding a legal
      page without keeping it reachable during maintenance fails here rather
      than being discovered during an incident.
    */
    expect([...ALWAYS_REACHABLE].sort()).toEqual([...LEGAL_ROUTES].sort());
  });

  it("covers every document plus the index", () => {
    expect(LEGAL_ROUTES).toContain(LEGAL.root);
    for (const key of Object.keys(LEGAL_DOCS) as Array<keyof typeof LEGAL_DOCS>) {
      expect(LEGAL_ROUTES).toContain(LEGAL[key]);
    }
  });

  it("uses absolute paths with no trailing slash", () => {
    // A trailing slash would miss the router's own path and quietly fall
    // through to the catch-all redirect.
    for (const route of LEGAL_ROUTES) {
      expect(route.startsWith("/")).toBe(true);
      expect(route.endsWith("/")).toBe(false);
    }
  });
});

describe("mainnet launch disclosures", () => {
  it("distinguishes real coins and capped device access from practice funds", () => {
    const terms = JSON.stringify(TERMS);
    expect(terms).toMatch(/mainnet.{0,70}real coins/i);
    expect(terms).toMatch(/device.{0,90}(limits|expiry)/i);
  });

  it("describes the limited mainnet report separately from optional testnet replay", () => {
    const text = JSON.stringify(PRIVACY);
    expect(text).toMatch(/mainnet.{0,180}error type.{0,80}time.{0,80}report ID/i);
    expect(text).toMatch(/mainnet.{0,160}no replay|no replay.{0,30}mainnet/i);
    expect(text).toMatch(/testnet.{0,180}masked/i);
    expect(text).not.toMatch(/almost certainly nothing|only turned on around an error/i);
  });

  it("makes trading, device, transfer and bridge risks available during maintenance", () => {
    expect(LEGAL_ROUTES).toContain("/risks");
    expect(ALWAYS_REACHABLE).toContain("/risks");
    const risks = JSON.stringify(LEGAL_DOCS.risks);
    expect(risks).toMatch(/part of a trade/i);
    expect(risks).toMatch(/lost.{0,25}reply/i);
    expect(risks).toMatch(/device.{0,120}limits/i);
    expect(risks).toMatch(/bridge.{0,120}network/i);
    expect(risks).toMatch(/fee/i);
  });
});

it("uses the selected spot sanctions scope for people, territories and use on behalf of others", () => {
  const text = TERMS.sections.map(section => section.body.join(" ")).join(" ");
  for (const term of [/sanctions/i, /citizen/i, /live in|resident/i, /formed|organized/i, /US sanctions/i, /on behalf of/i]) {
    expect(text).toMatch(term);
  }
  expect(text).not.toMatch(/United Kingdom|Canada/);
});

it("explains the browser eligibility check and distinguishes it from provider records", () => {
  const text = JSON.stringify(PRIVACY);
  expect(text).toMatch(/eligibility|who can use mainnet/i);
  expect(text).toMatch(/reload.{0,60}(answer|check)|answer.{0,70}reload/i);
  expect(text).toMatch(/IP address/i);
  expect(text).not.toMatch(/nothing is sold or shared|nothing to hold one against/i);
});
