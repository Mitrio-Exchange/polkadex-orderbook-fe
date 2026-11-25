import { describe, expect, it } from "vitest";
import { setupEntry } from "./setupEntry";

const pair = (address: string) => ({ address, meta: { name: "Key" } });

/*
  Story A3: a first visit goes straight to the one review screen. The key
  chooser ("trading account" step) is shown only when there is a key to choose
  or to explain: one usable here, or one set up in another browser.
*/
const CHOSEN = { chosen: "main", selected: "main" };

describe("where setup starts after choosing a wallet account", () => {
  it("opens the review when the chain lists no key and none is here", () => {
    expect(setupEntry({ ...CHOSEN, known: true, registered: [], localPairs: [] })).toBe("review");
  });

  it("opens the review when the only key here was never set up on the chain", () => {
    expect(setupEntry({ ...CHOSEN, known: true, registered: [], localPairs: [pair("a")] })).toBe("review");
  });

  it("opens the chooser when a key here can trade", () => {
    expect(setupEntry({ ...CHOSEN, known: true, registered: ["a"], localPairs: [pair("a")] })).toBe("choose");
  });

  it("opens the chooser when a key was set up in another browser", () => {
    expect(setupEntry({ ...CHOSEN, known: true, registered: ["b"], localPairs: [] })).toBe("choose");
  });

  it("does not claim there is no key while the chain list is not known", () => {
    // An unread list is not an empty one (the rule underneath most of them, CLAUDE.md).
    expect(setupEntry({ ...CHOSEN, known: false, registered: [], localPairs: [] })).toBe("choose");
  });

  /*
    Review of sprint 4 (high): the decision ran straight after onSelectWallet,
    with the key list of the render BEFORE the choice. The provider filters that
    list by the selected wallet, so it was empty and a wallet with keys skipped
    the chooser. It now waits until the provider has the chosen wallet selected.
  */
  it("waits while the provider has not yet selected the chosen wallet", () => {
    expect(setupEntry({ chosen: "main", selected: undefined, known: true, registered: [], localPairs: [] })).toBe("wait");
    expect(setupEntry({ chosen: "main", selected: "previous", known: true, registered: ["b"], localPairs: [] })).toBe("wait");
  });
});
