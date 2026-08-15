import { describe, expect, it } from "vitest";

import {
  alreadyImported,
  describeImportError,
  parseBackupFile,
} from "./importBackup";

/** Narrows, so the assertions read as intent rather than as a union trick. */
const refusal = (r: ReturnType<typeof parseBackupFile>): string => {
  if (r.ok) throw new Error("expected the file to be refused, but it parsed");
  return r.message;
};

const validBackup = JSON.stringify({
  address: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY",
  encoded: "MFMCAQEwBQYDK2VwBCIEIA==",
  encoding: { content: ["pkcs8", "sr25519"], type: ["scrypt", "xsalsa20-poly1305"], version: "3" },
  meta: { name: "Trading account", whenCreated: 1723680000000 },
});

describe("parseBackupFile", () => {
  it("accepts a real backup", () => {
    const r = parseBackupFile(validBackup);
    expect(r.ok).toBe(true);
    expect(r.ok && r.file.address).toContain("5Grwva");
  });

  it("tells the four failures apart, because they need four different actions", () => {
    /*
      The provider reports all of these as `console.log("Error", e)`, so they
      reach the user as the same nothing - and "already imported" then looks
      exactly like "wrong password", sending someone hunting for a password that
      was never the problem.
    */
    const notJson = parseBackupFile("this is not json");
    const noAddress = parseBackupFile(JSON.stringify({ encoded: "abc" }));
    const noKey = parseBackupFile(JSON.stringify({ address: "5Grwva", meta: {} }));

    expect(notJson.ok).toBe(false);
    expect(noAddress.ok).toBe(false);
    expect(noKey.ok).toBe(false);

    const messages = [notJson, noAddress, noKey].map(refusal);
    // Three distinct sentences, not one generic refusal three times.
    expect(new Set(messages).size).toBe(3);
  });

  it("points a wrong-file user at the right file", () => {
    const r = parseBackupFile("%PDF-1.4 ...");
    expect(r.ok).toBe(false);
    expect(refusal(r)).toContain(".json file you downloaded");
  });

  it("names the address-without-key case specifically", () => {
    // A file with an address and no key is what an address-book export looks
    // like, and someone could reasonably expect it to work.
    const r = parseBackupFile(JSON.stringify({ address: "5Grwva", encoded: "" }));
    expect(r.ok).toBe(false);
    expect(refusal(r)).toContain("cannot sign");
  });

  it("rejects an empty file as empty rather than as malformed", () => {
    expect(parseBackupFile("").ok).toBe(false);
    expect(parseBackupFile("   ").ok).toBe(false);
    const r = parseBackupFile("");
    expect(refusal(r)).toContain("empty");
  });

  it("does not reject a valid backup for having extra fields", () => {
    // Keyring versions differ. Being strict here costs someone their account,
    // which is the wrong direction to be wrong in.
    const withExtras = JSON.parse(validBackup);
    withExtras.somethingNew = { from: "a later version" };
    expect(parseBackupFile(JSON.stringify(withExtras)).ok).toBe(true);
  });

  it("rejects JSON that is not an object", () => {
    expect(parseBackupFile("[1,2,3]").ok).toBe(false);
    expect(parseBackupFile('"a string"').ok).toBe(false);
    expect(parseBackupFile("null").ok).toBe(false);
  });
});

describe("alreadyImported", () => {
  it("is checked before importing, because re-importing is not an error", () => {
    expect(alreadyImported("5Grwva", ["5Other", "5Grwva"])).toBe(true);
    expect(alreadyImported("5Grwva", ["5Other"])).toBe(false);
  });

  it("survives a keyring list with holes in it", () => {
    expect(alreadyImported("5Grwva", [null, undefined, "5Grwva"])).toBe(true);
    expect(alreadyImported("5Grwva", [])).toBe(false);
  });
});

describe("describeImportError", () => {
  it("says the password is wrong rather than quoting a decode error", () => {
    const msg = describeImportError(new Error("Unable to decode using the supplied passphrase"));
    expect(msg).toContain("password did not work");
    expect(msg).not.toContain("passphrase");
  });

  it("keeps an unexpected error's own words", () => {
    expect(describeImportError(new Error("quota exceeded"))).toContain("quota exceeded");
  });

  it("always says something", () => {
    for (const nothing of [undefined, null, "", {}]) {
      expect(describeImportError(nothing).length).toBeGreaterThan(0);
    }
  });
});
