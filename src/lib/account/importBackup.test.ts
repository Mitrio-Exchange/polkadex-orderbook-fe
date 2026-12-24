import { describe, expect, it } from "vitest";
import { ss58 } from "@/venue/codec";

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

  it("distinguishes an unreadable file, a missing address and a missing key", () => {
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
    expect(refusal(r)).toContain("no key");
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

  it("ignores a lock written in the file, which would ask for a passkey that cannot open it", () => {
    const result = parseBackupFile(JSON.stringify({ address: "5Grw", encoded: "abc", meta: { name: "This device", keyLock: { version: 1 } } }));
    expect(result).toEqual({ ok: true, file: { address: "5Grw", encoded: "abc", meta: { name: "This device" } } });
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

  it.each([
    [new Error("Unable to decode using the supplied passphrase"), "That password did not work. Use the password for this backup file."],
    ["Password required to decode encrypted data", "Type the password for this backup file."],
    [new Error("Unable to decode non-pkcs8 type, [fixture] found"), "This file uses a key format we cannot read. Choose another backup for this key."],
    [new DOMException("private storage detail", "QuotaExceededError"), "This browser has no room to save the key. Keep the file and try another browser."],
    [new Error("quota exceeded"), "This browser has no room to save the key. Keep the file and try another browser."],
    [new Error("unexpected decode diagnostic"), "We could not confirm the restore. Check your keys in this browser before you try again."],
    [new Error("unexpected wallet detail"), "We could not confirm the restore. Check your keys in this browser before you try again."],
  ])("gives the specific next step for restore failure %#", (failure, expected) => {
    expect(describeImportError(failure)).toBe(expected);
  });

  it("always says something", () => {
    for (const nothing of [undefined, null, "", {}]) {
      expect(describeImportError(nothing).length).toBeGreaterThan(0);
    }
  });
});

it.each([
  ["   ", "That file is empty. Choose the backup for this key."],
  ["{", "Choose the .json file you downloaded when you backed up this key."],
  ["[]", "Choose the .json file you downloaded when you backed up this key."],
  ['{"encoded":"fixture"}', "That file has no key address. Choose the backup for this key."],
  ['{"address":"fixture"}', "That file has an address but no key. Choose the backup for this key."],
])("explains which file to choose for %s", (text, message) => {
  expect(refusal(parseBackupFile(text))).toBe(message);
});

it("spots an existing key across address formats and skips bad list entries", () => {
  const key = "0x" + "11".repeat(32);
  expect(alreadyImported(key, [null, "bad", ss58(key)])).toBe(true);
  expect(alreadyImported(ss58(key), ["bad", "0x" + "22".repeat(32)])).toBe(false);
});
