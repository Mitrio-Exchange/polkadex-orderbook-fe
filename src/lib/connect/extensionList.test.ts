import { describe, expect, it, vi } from "vitest";

import { extensionTitle, listExtensions } from "./extensionList";

describe("extensionTitle", () => {
  it("gives wallets their real names instead of slugs", () => {
    expect(extensionTitle("polkadot-js")).toBe("Polkadot.js");
    expect(extensionTitle("subwallet-js")).toBe("SubWallet");
    // The one that matters: nobody recognises their wallet from this id.
    expect(extensionTitle("metamask-polkadot-snap")).toBe("MetaMask");
  });

  it("makes an unknown id readable rather than showing it raw", () => {
    expect(extensionTitle("some-new-wallet")).toBe("Some New Wallet");
  });
});

describe("listExtensions", () => {
  it("marks a wallet usable only when it is actually injected", () => {
    const enable = vi.fn();
    const list = listExtensions({ "polkadot-js": "installed" }, { "polkadot-js": { enable } });
    expect(enable).not.toHaveBeenCalled();
    expect(list).toEqual([{ id: "polkadot-js", title: "Polkadot.js", usable: true }]);
  });

  it("labels the Polkadot.js connection as Nova only inside the Nova wallet browser", () => {
    const status = { "polkadot-js": "installed", "subwallet-js": "installed" };
    const injected = { "polkadot-js": { enable: vi.fn() }, "subwallet-js": { enable: vi.fn() } };
    expect(listExtensions(status, injected, true)).toEqual([
      { id: "polkadot-js", title: "Nova Wallet", usable: true },
      { id: "subwallet-js", title: "SubWallet", usable: true },
    ]);
    expect(listExtensions(status, injected, false)[0].title).toBe("Polkadot.js");
  });

  it("does not offer a remembered Nova alias as a second connection", () => {
    const status = { novawallet: "installed", "polkadot-js": "installed" };
    const injection = { enable: vi.fn() };
    expect(listExtensions(status, { novawallet: injection, "polkadot-js": injection }, true).map(w => w.id))
      .toEqual(["polkadot-js"]);
  });

  it.each([null, {}, { enable: true }])("keeps an incomplete wallet unavailable (%j)", (injection) => {
    const [wallet] = listExtensions({ "subwallet-js": "installed" }, { "subwallet-js": injection });
    expect(wallet.usable).toBe(false);
  });

  it("keeps an unavailable wallet recoverable without asking for a page reload", () => {
    const [wallet] = listExtensions({ talisman: "installed" }, {});
    expect(wallet.usable).toBe(false);
    expect(wallet.reason).toBeTruthy();
    expect(wallet.reason).not.toMatch(/reload/i);
  });

  it("catches the MetaMask case and names the missing snap", () => {
    /*
      The reported case. The provider marks metamask-polkadot-snap installed
      whenever MetaMask exists, because polkadexSnapAvailable() only checks that
      MetaMask is present and that wallet_getSnaps responds - not that the
      Polkadex snap is among the results. Selecting it silently produced an
      empty account list.
    */
    const [mm] = listExtensions(
      { "metamask-polkadot-snap": "installed" },
      { "polkadot-js": {} }
    );

    expect(mm.usable).toBe(false);
    // The snap is ChainSafe's "MetaMask Polkadot Snap", a third-party artifact
    // at snaps.metamask.io/snap/npm/chainsafe/polkadot-snap. Its name is NOT
    // ours and does not follow the chain rename - this assertion is a literal
    // on purpose, because the string a user has to search for is fixed.
    expect(mm.reason).toContain("Polkadot Snap");
    // Must not send someone off to reinstall MetaMask - that is not the fault.
    expect(mm.reason).not.toContain("Install MetaMask");
  });

  it("does not claim usability when injectedWeb3 is missing entirely", () => {
    const [only] = listExtensions({ "polkadot-js": "installed" }, null);
    expect(only.usable).toBe(false);
  });

  it("is empty rather than throwing when nothing is detected", () => {
    expect(listExtensions(null, null)).toEqual([]);
    expect(listExtensions({}, {})).toEqual([]);
  });

  it("gives every unusable entry a reason", () => {
    // An unusable row with no explanation is the bug this module exists to end.
    const list = listExtensions(
      { "polkadot-js": "installed", "metamask-polkadot-snap": "installed", weird: "installed" },
      {}
    );
    for (const e of list) {
      if (!e.usable) expect(String(e.reason).length).toBeGreaterThan(0);
    }
  });
});

it("offers a next step for a wallet whose connection method is not ready", () => {
  const [wallet] = listExtensions({ talisman: "installed" }, { talisman: {} });
  expect(wallet.usable).toBe(false);
  expect(wallet.reason).toMatch(/open.*wallet/i);
  expect(wallet.reason).toMatch(/check again|try again/i);
});

it("names the Polkadot Snap without assuming why MetaMask is not ready", () => {
  const id = "metamask-polkadot-snap";
  const [wallet] = listExtensions({ [id]: "installed" }, { [id]: {} });
  expect(wallet.usable).toBe(false);
  expect(wallet.reason).toContain("MetaMask Polkadot Snap");
  expect(wallet.reason).toMatch(/check/i);
  expect(wallet.reason).not.toMatch(/needs.*installed|reinstall/i);
});
