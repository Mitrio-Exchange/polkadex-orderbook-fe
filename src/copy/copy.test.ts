import { describe, expect, it } from "vitest";

import { ADVANCED_WORDS, JARGON, allStrings, copyProblems, syllables } from "./check";
import { ADVANCED_TERMS } from "./advancedTerms";
import { TERMS } from "./terms";

/*
  EVERY DECK, FOUND RATHER THAN LISTED (story A2, sprint 2).

  This file used to import each deck by name, so a new deck was unchecked until
  someone remembered to add it here. Every module in src/copy is now checked:
  each string it exports, and each function called with sample values.
*/
const DECKS = import.meta.glob<Record<string, unknown>>(["./*.ts", "!./*.test.ts", "!./check.ts"], { eager: true });
const SOURCES = import.meta.glob<string>(["./*.ts", "!./*.test.ts", "!./check.ts", "!./terms.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

const deckName = (path: string) => path.replace(/^\.\//, "").replace(/\.ts$/, "");

/**
 * The Advanced view's decks (docs/UX.md 6.1: "Advanced may use ..."). They may use the Advanced
 * word list, ADVANCED_WORDS in check.ts, and nothing more; every other check still applies. A deck
 * joins this list by review, and no other deck may import ADVANCED_TERMS.
 */
const ADVANCED_DECKS = ["advancedTerms", "orderOptions"];

/* The Simple view's own code, to check it never reaches an Advanced deck directly. */
const SIMPLE_SOURCES = import.meta.glob<string>(["../features/simpleTrade/**/*.{ts,tsx}", "!../features/simpleTrade/**/*.test.{ts,tsx}"], {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("every deck passes the copy checks (PRODUCT.md P9, P10)", () => {
  const cases = Object.entries(DECKS).flatMap(([path, deck]) => {
    const name = deckName(path);
    const allow = ADVANCED_DECKS.includes(name) ? [...ADVANCED_WORDS] : [];
    return allStrings(deck).map((text) => [name, text, allow] as const);
  });

  it.each(cases)("%s: %s", (_name, text, allow) => {
    expect(copyProblems(text, allow)).toEqual([]);
  });

  it("finds the decks on its own, including the ones added in sprint 2", () => {
    const names = Object.keys(DECKS).map(deckName);
    for (const known of ["simpleTrade", "addFunds", "funds", "moveFunds", "sendToWallet", "collect", "unlock", "shell"]) {
      expect(names).toContain(known);
    }
    expect(names).not.toContain("check");
    expect(names.some((n) => n.endsWith(".test"))).toBe(false);
  });

  it.each(["node", "chain", "sponsor"])("keeps %s out of setup and recovery without exceptions", word => {
    expect(JARGON).toContain(word);
    expect(copyProblems(word)).toContain(`jargon "${word}"`);
    for (const name of ["deviceSetup", "deviceAccess", "deviceRemoval", "depositRecovery", "recoveryPrivacy"]) {
      expect(ADVANCED_DECKS).not.toContain(name);
      expect(cases.some(([deck]) => deck === name)).toBe(true);
      expect(cases.filter(([deck]) => deck === name).every(([, , allow]) => !allow.length)).toBe(true);
    }
  });

  it("every term passes too", () => {
    for (const t of Object.values(TERMS)) expect(copyProblems(t)).toEqual([]);
  });
});

describe("the Advanced view's word list (docs/UX.md 6.1)", () => {
  it("lets an Advanced deck say Post only, order book, depth and spread, and no other deck", () => {
    for (const text of ["Post only", "Order book", "Depth", "Spread", "Maker fee 0.1%"]) {
      expect(copyProblems(text).length, text).toBeGreaterThan(0);
      expect(copyProblems(text, [...ADVANCED_WORDS]), text).toEqual([]);
    }
  });

  it("is a short list of words the checks otherwise ban, without the Simple view's plainer ones", () => {
    for (const w of ADVANCED_WORDS) expect(JARGON).toContain(w);
    // The Advanced form still says trade and done, waits and cancels, in plain words.
    for (const w of ["post-only", "fill", "filled", "resting", "gtc", "ioc", "open order", "slippage", "withdraw", "sign"]) {
      expect(ADVANCED_WORDS).not.toContain(w);
    }
    expect(copyProblems("Your order was filled.", [...ADVANCED_WORDS])).toEqual(['jargon "fill"', 'jargon "filled"']);
  });

  it("names the Advanced decks, and only they use the Advanced terms", () => {
    const names = Object.keys(DECKS).map(deckName);
    for (const d of ADVANCED_DECKS) expect(names).toContain(d);
    for (const [path, source] of Object.entries(SOURCES)) {
      const name = deckName(path);
      if (ADVANCED_DECKS.includes(name)) continue;
      expect(source, `${name} is a Simple deck and imports the Advanced terms`).not.toMatch(/advancedTerms|ADVANCED_TERMS/);
    }
  });

  it("names no Advanced deck that uses none of the words, so the list of decks cannot grow quietly", () => {
    for (const d of ADVANCED_DECKS) {
      const used = allStrings(DECKS[`./${d}.ts`]).some((text) => copyProblems(text).some((p) => ADVANCED_WORDS.some((w) => p === `jargon "${w}"`)));
      expect(used, `${d} is listed as Advanced but uses no Advanced word`).toBe(true);
    }
  });

  it("keeps the Simple view's code away from the Advanced decks", () => {
    expect(Object.keys(SIMPLE_SOURCES).length).toBeGreaterThan(3);
    for (const [path, source] of Object.entries(SIMPLE_SOURCES)) {
      expect(source, path).not.toMatch(/copy\/(advancedTerms|orderOptions)["']/);
    }
    // The twin: the probe does match an import of one.
    expect(`import { ORDER_OPTIONS } from "@/copy/orderOptions";`).toMatch(/copy\/(advancedTerms|orderOptions)["']/);
  });

  it("still bans Post only, spaced or hyphenated, in every deck that is not Advanced", () => {
    expect(copyProblems("Post only")).toContain('jargon "post only"');
    expect(copyProblems("Post-only")).toContain('jargon "post-only"');
  });

  it("keeps the order book heading in the Advanced vocabulary", () => {
    expect(ADVANCED_TERMS.book).toBe("Order book");
    expect(Object.values(TERMS)).not.toContain(ADVANCED_TERMS.book);
  });

  it("calls the option Post only, as PR #44 shipped it, and keeps it out of TERMS", () => {
    expect(ADVANCED_TERMS.postOnly).toBe("Post only");
    expect(Object.values(TERMS)).not.toContain(ADVANCED_TERMS.postOnly);
    expect(Object.keys(TERMS)).not.toContain("postOnly");
  });
});

describe("concept words are typed only in TERMS (docs/UX.md 6, REBRANDING.md)", () => {
  // Terms of two or more words: single words like "Done" are also ordinary
  // button labels ("Done" closing a panel) and are not the concept.
  const phrases = [...new Set(Object.values(TERMS).filter((t) => t.includes(" ")))];

  const literalOf = (phrase: string) =>
    new RegExp(`["'\`]${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`](?![A-Za-z])`, "i");
  const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it.each(Object.entries(SOURCES).map(([path, source]) => [deckName(path), source]))("%s retypes no term", (_name, source) => {
    for (const phrase of phrases) expect(code(source), phrase).not.toMatch(literalOf(phrase));
  });

  it("would catch a retyped term in any casing", () => {
    // Positive twin: the probe above does match what it exists to catch.
    const literal = literalOf(TERMS.connectWallet);
    expect(code(`title: "Connect Wallet",`)).toMatch(literal);
    expect(code(`title: TERMS.connectWallet,`)).not.toMatch(literal);
    // A sentence that starts with a term is not the term: "This device's key".
    expect(code(`stored: "This device's key",`)).not.toMatch(literalOf(TERMS.thisDevice));
    // Comments may quote a term.
    expect(code(`/* "Connect wallet" was here */`)).not.toMatch(literal);
  });
});

describe("the checks catch what they exist to catch", () => {
  it("a long sentence", () => {
    expect(copyProblems("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.")).toHaveLength(1);
  });

  it("jargon, whole words only", () => {
    expect(copyProblems("Your market order was filled.")).toEqual(['jargon "market order"', 'jargon "fill"', 'jargon "filled"']);
    // Inflected forms are the same word.
    expect(copyProblems("Signed and deposited.")).toEqual(['jargon "deposit"', 'jargon "sign"']);
    // "sign" inside "design" or "signal" is not the word sign.
    expect(copyProblems("A design signal.")).toEqual([]);
  });

  it("the network words added in sprint 2", () => {
    expect(copyProblems("The node is behind.")).toEqual(['jargon "node"']);
    expect(copyProblems("It is on chain now.")).toEqual(['jargon "chain"']);
    expect(copyProblems("We sponsor your setup.")).toEqual(['jargon "sponsor"']);
    // Not inside other words.
    expect(copyProblems("Check the nodes list.")).toEqual(['jargon "node"']);
    expect(copyProblems("A keychain.")).toEqual([]);
  });

  it("an allow list skips only the named words", () => {
    expect(copyProblems("The node said no to your deposit.", ["node"])).toEqual(['jargon "deposit"']);
    expect(copyProblems("The node said no.", ["node"])).toEqual([]);
    // Allowing jargon never skips the promise check.
    expect(copyProblems("The node is safe.", ["node"])).toEqual(['promise "safe"']);
  });

  it("promises the venue cannot always keep", () => {
    expect(copyProblems("Your funds are safe.")).toEqual(['promise "safe"']);
    expect(copyProblems("Trading is free and instant.")).toEqual(['promise "instant"', 'promise "free"']);
  });

  it("long words, but not coin tickers or numbers", () => {
    expect(copyProblems("Unfortunately this is unavailable.").some((p) => p.startsWith("long word"))).toBe(true);
    expect(copyProblems("You get about 12.3 PDEX for 99.80 USDT.")).toEqual([]);
  });

  it("counts syllables well enough to rank words", () => {
    expect(syllables("buy")).toBe(1);
    expect(syllables("money")).toBe(2);
    expect(syllables("available")).toBeGreaterThan(3);
  });
});

it("includes amount and price corrections in the automatic copy checks", () => {
  const deck = DECKS["./amountInput.ts"];
  expect(deck).toBeDefined();
  const messages = allStrings(deck);
  expect(messages.some(text => /price/i.test(text) && /digits/i.test(text))).toBe(true);
  expect(messages.some(text => /amount/i.test(text) && /digits/i.test(text))).toBe(true);
  expect(messages.some(text => /smallest/i.test(text))).toBe(true);
  expect(messages.some(text => /smaller|reduce|lower/i.test(text))).toBe(true);
});

it("checks the wording of the Advanced book price actions and order type change", () => {
  const messages = allStrings(DECKS["./terminal.ts"]);
  expect(messages.some(text => /use bid price/i.test(text))).toBe(true);
  expect(messages.some(text => /use ask price/i.test(text))).toBe(true);
  expect(messages).toContain("No price to use");
  expect(messages.some(text => /limit/i.test(text) && /not sent|no order was placed/i.test(text))).toBe(true);
});

it("keeps Advanced order choices, units and unlock wording in the copy decks", () => {
  const pages = import.meta.glob<string>("../pages/Trade.tsx", { query: "?raw", import: "default", eager: true });
  const page = pages["../pages/Trade.tsx"];
  expect(page).toContain("function PlaceOrder");
  const typed = /["'` ](?:Buy|Sell|Limit|Market|place this order)["'`]|(?:Price|Amount) \(\$\{/;
  expect('label: "Limit"').toMatch(typed);
  expect(page.slice(page.indexOf("function PlaceOrder"), page.indexOf("function LabeledInput"))).not.toMatch(typed);
});

it("shares the market summary labels across the market list and trade screen", () => {
  const pages = import.meta.glob<string>(["../pages/Trade.tsx", "../pages/Markets.tsx"], {
    query: "?raw", import: "default", eager: true,
  });
  expect(Object.keys(pages)).toHaveLength(2);
  for (const page of Object.values(pages)) {
    expect(page).toContain("DAY_FIGURES.last");
    expect(page).toContain("DAY_FIGURES.change");
    expect(page).toContain("DAY_FIGURES.volume");
    expect(page).not.toMatch(/(?:label="|>)(?:Last|24h|Volume|24h Volume)(?:"|<)/);
  }
});

it("takes the Markets title, search, pair heading and empty messages from shared copy", () => {
  const pages = import.meta.glob<string>("../pages/Markets.tsx", { query: "?raw", import: "default", eager: true });
  const page = pages["../pages/Markets.tsx"];
  expect(page).toContain("TERMS.markets");
  expect(page).not.toMatch(/title="Markets"|placeholder="Search pair|>Pair<|No pair matches|No markets are listed/);
});

it("checks chart messages and the interval group with the other copy decks", () => {
  const sources = import.meta.glob<string>(["../lib/chart/udf.ts", "../components/trading/PriceChart.tsx"], {
    query: "?raw", import: "default", eager: true,
  });
  expect(Object.values(DECKS).some(deck => "CHART_COPY" in deck)).toBe(true);
  expect(sources["../lib/chart/udf.ts"]).not.toContain("const CHART_COPY =");
  expect(sources["../components/trading/PriceChart.tsx"]).not.toContain('aria-label="Candle interval"');
});

it("checks device signing guidance in the shared copy suite", () => {
  const source = import.meta.glob<string>("../lib/account/signingGate.ts", {
    query: "?raw", import: "default", eager: true,
  })["../lib/account/signingGate.ts"];
  expect(source).toMatch(/from ["']@\/copy\//);
  expect(source).not.toMatch(/["'](?:Choose|Unlock|Connect|Could not|This trading) /);
});

it("includes the MetaMask Polkadot Snap remedy in the checked wallet copy", () => {
  const wallet = DECKS["./connectWallet.ts"].CONNECT_WALLET;
  expect(JSON.stringify(wallet)).toContain("MetaMask Polkadot Snap");
  const source = import.meta.glob<string>("../lib/connect/extensionList.ts", {
    query: "?raw", import: "default", eager: true,
  })["../lib/connect/extensionList.ts"];
  expect(source).not.toMatch(/reason:\s*["'`]/);
});

it("checks test coin guidance for a lost reply and a rate limit", () => {
  const messages = allStrings(DECKS["./faucet.ts"]);
  expect(messages.some(text => /check.*(wallet|balance)/i.test(text))).toBe(true);
  expect(messages.some(text => /wait|later/i.test(text))).toBe(true);
});

it("keeps the test coin journey and its helper messages in checked copy", () => {
  const sources = import.meta.glob<string>(["../lib/faucet/faucet.ts", "../pages/Faucet.tsx"], {
    query: "?raw", import: "default", eager: true,
  });
  expect(Object.values(TERMS)).toContain("Test coins");
  const helper = sources["../lib/faucet/faucet.ts"];
  expect(helper).toMatch(/from ["']@\/copy\/faucet/);
  expect(helper).not.toMatch(/(?:return|body:|purpose:|label:)\s+["'`][A-Z][a-z]+ /);
  expect(sources["../pages/Faucet.tsx"]).not.toMatch(/(?:title|label)="(?:Test|Network|Token|Coin)/);
});

it("keeps connection labels and guidance in checked copy", () => {
  const sources = import.meta.glob<string>("../lib/chain/connectionStatus.ts", {
    query: "?raw", import: "default", eager: true,
  });
  const helper = sources["../lib/chain/connectionStatus.ts"];
  expect(helper).toMatch(/from ["']@\/copy\//);
  expect(helper).not.toMatch(/(?:return|=>)\s*["'`](Connected|Connecting|No connection)["'`]|`No connection to/);
});

it("keeps the bridge fee labels and advice in the checked deck", () => {
  const sources = import.meta.glob<string>(["../lib/bridge/feeBreakdown.ts", "../components/bridge/BridgeFees.tsx"], {
    query: "?raw", import: "default", eager: true,
  });
  const helper = sources["../lib/bridge/feeBreakdown.ts"];
  expect(helper).not.toMatch(/(?:label:|note:|return|"(?:source-wallet|from-the-amount|polkadex-account)":)\s+["`][A-Z$]/);
  expect(sources["../components/bridge/BridgeFees.tsx"]).not.toContain(">You receive<");
});

it("uses checked copy for bridge fields and capacity remedies", () => {
  const sources = import.meta.glob<string>(["../lib/wallet/capacity.ts", "../pages/Bridge.tsx"], {
    query: "?raw", import: "default", eager: true,
  });
  const helper = sources["../lib/wallet/capacity.ts"].split("export const bridgeCapacity")[1].split("export const remainingAfter")[0];
  expect(helper).not.toMatch(/reason:\s*["`]/);
  expect(sources["../pages/Bridge.tsx"]).not.toMatch(/(?:title|label|role)="(?:Token|Coin|Amount|Swap direction|Bridge|From|To)"/);
});
