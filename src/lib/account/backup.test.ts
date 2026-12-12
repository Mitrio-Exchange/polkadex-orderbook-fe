import { describe, expect, it } from "vitest";

import {
  availableArtifacts,
  backupFilename,
  canExport,
  describeExportError,
  keyElsewhereMessage,
} from "./backup";

describe("canExport", () => {
  it("is false for an account whose key is in another browser", () => {
    // Offering export there would promise a file that cannot be produced.
    expect(canExport(false)).toBe(false);
    expect(canExport(true)).toBe(true);
  });
});

describe("availableArtifacts", () => {
  it("offers the JSON whenever we hold the pair", () => {
    expect(availableArtifacts({ heldLocally: true, mnemonicInHand: false })).toEqual(["json"]);
  });

  it("offers the mnemonic only while it is genuinely still in hand", () => {
    /*
      A mnemonic cannot be recovered from a keyring pair - it is generated once,
      shown once, and gone. Listing it as available afterwards would send the
      user looking for something that no longer exists anywhere.
    */
    expect(availableArtifacts({ heldLocally: true, mnemonicInHand: true })).toEqual([
      "mnemonic",
      "json",
    ]);
  });

  it("offers nothing for an account held nowhere here", () => {
    expect(availableArtifacts({ heldLocally: false, mnemonicInHand: false })).toEqual([]);
  });
});

describe("keyElsewhereMessage", () => {
  it("names the artifact that can actually be produced", () => {
    /*
      THE CORRECTION. The shipped message said "Import its recovery phrase
      here", which assumes an artifact most users do not have: the phrase is
      displayed once at creation and is not derivable afterwards. The portable
      thing is the encrypted JSON.
    */
    const msg = keyElsewhereMessage();
    expect(msg).toMatch(/key.*browser/i);
    expect(msg).toContain("Export a backup file there");
    expect(msg).toContain("import it here");
  });

  it("still mentions the phrase, but as the conditional path it is", () => {
    const msg = keyElsewhereMessage();
    expect(msg).toContain("If you saved the secret words");
    expect(msg).not.toMatch(/trading account|recovery phrase/i);
  });

  it("says where the backup comes from rather than just naming one", () => {
    // "Import a backup" with no statement of where backups come from is its own
    // dead end.
    expect(keyElsewhereMessage()).toContain("browser that created it");
  });
});

describe("describeExportError", () => {
  it("turns the keyring's decode error into the one thing it can mean", () => {
    const msg = describeExportError(new Error("Unable to decode using the supplied passphrase"));
    expect(msg).toContain("password did not work");
    // The user has no reason to know what a passphrase decode is.
    expect(msg).not.toContain("decode");
  });

  it.each(["disk full", "private password detail", "decode failed"])("keeps unknown export details private (%s)", detail => {
    const message = describeExportError(new Error(detail));
    expect(message).not.toContain(detail);
    expect(message).toMatch(/check.*download/i);
  });

  it("still says something when there is nothing to go on", () => {
    // The provider swallowed failures into console.log, so a wrong password
    // produced no file and no message - a button that appeared broken.
    for (const nothing of [undefined, null, "", {}]) {
      expect(describeExportError(nothing).length).toBeGreaterThan(0);
    }
  });
});

describe("backupFilename", () => {
  it("includes the address so three backups are not three puzzles", () => {
    // A user with three files called trading-account.json has a puzzle, not a
    // backup.
    expect(backupFilename("Trading account", "5GrwvaEF5zXb26Fz")).toBe(
      "Trading-account-5GrwvaEF.json"
    );
  });

  it("survives a name with characters a filesystem dislikes", () => {
    // Four dashes between "main" and "account": quote, space, slash, space.
    // My first expectation said five - the code was right and the arithmetic
    // was mine.
    expect(backupFilename('my "main" / account', "5Grwvaqq")).toBe(
      "my--main----account-5Grwvaqq.json"
    );
  });

  it("falls back rather than producing a nameless file", () => {
    expect(backupFilename(undefined, "5Grwvaqq")).toBe("trading-account-5Grwvaqq.json");
    expect(backupFilename(undefined, "")).toBe("trading-account-unknown.json");
  });
});
