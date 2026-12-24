// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Keyring } from "@polkadot/keyring";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { downloadKeyBackup } from "./downloadBackup";

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("file-saver", () => ({ default: { saveAs: save } }));
beforeAll(async () => { await cryptoWaitReady(); });
beforeEach(() => { save.mockReset(); });
describe("local encrypted backup", () => {
  it("makes a restorable encrypted JSON file and restores the original locked state", async () => {
    const keyring = new Keyring({ type: "sr25519" });
    const original = keyring.addFromUri("//Alice", { name: "Test device" });
    const password = "test backup phrase";
    const backupPassword = "a different backup phrase";
    const locked = keyring.addFromJson(original.toJson(password));
    locked.lock();
    downloadKeyBackup({ account: locked, password, backupPassword });
    expect(locked.isLocked).toBe(true);
    const [blob, filename] = save.mock.calls[0];
    const json = JSON.parse(await blob.text());
    expect(blob.type).toBe("application/json");
    expect(filename).toMatch(/\.json$/);
    expect(json.encoding.type).toContain("scrypt");
    const restored = new Keyring({ type: "sr25519" }).addFromJson(json);
    restored.unlock(backupPassword);
    expect(restored.address).toBe(original.address);
    expect(() => locked.unlock(password)).not.toThrow();
  });
  it("propagates encryption and download errors instead of reporting a file was saved", () => {
    const keyring = new Keyring({ type: "sr25519" });
    const original = keyring.addFromUri("//Alice");
    const locked = keyring.addFromJson(original.toJson("right password"));
    locked.lock();
    expect(() => downloadKeyBackup({ account: locked, password: "wrong password", backupPassword: "new backup phrase" })).toThrow();
    expect(save).not.toHaveBeenCalled();
    save.mockImplementation(() => { throw new Error("download blocked"); });
    expect(() => downloadKeyBackup({ account: locked, password: "right password", backupPassword: "new backup phrase" })).toThrow("download blocked");
    expect(locked.isLocked).toBe(true);
    expect(() => locked.unlock("right password")).not.toThrow();
  });
  it.each(["", "short", "1234567890123456", "123456 789012", "            "])("refuses weak or missing file passwords before exporting: %j", (backupPassword) => {
    const account = new Keyring({ type: "sr25519" }).addFromUri("//Alice");
    expect(() => downloadKeyBackup({ account, backupPassword })).toThrow();
    expect(save).not.toHaveBeenCalled();
  });
  it("leaves the lock out of the file, which has a password of its own", async () => {
    const keyLock = { version: 1, id: "BwcHBwcHBwcHBwcHBwcHBw", salt: "CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk" };
    const account = new Keyring({ type: "sr25519" }).addFromUri("//Alice", { name: "Test device", keyLock });
    downloadKeyBackup({ account, backupPassword: "another file password" });
    const json = JSON.parse(await save.mock.calls[0][0].text());
    expect(json.meta).toMatchObject({ name: "Test device" });
    expect(json.meta).not.toHaveProperty("keyLock");
    expect(account.meta.keyLock).toEqual(keyLock);
  });
  it("does not change an already unlocked key's encoded password", () => {
    const account = new Keyring({ type: "sr25519" }).addFromUri("//Alice");
    account.toJson("original password");
    downloadKeyBackup({ account, backupPassword: "another file password" });
    expect(account.isLocked).toBe(false);
    account.lock();
    expect(() => account.unlock("original password")).not.toThrow();
  });
});
