import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Keyring } from "@polkadot/ui-keyring";
import { BrowserStore } from "@polkadot/ui-keyring/stores/Browser";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { KEY_LOCK as T } from "@/copy/keyLock";
import { UNLOCK } from "@/copy/unlock";
import { lockKind, setKeyLock, type LockWallet } from "@/lib/account/keyLock";
import { PasskeyError } from "@/lib/account/passkey";
import { KeyLock } from "./KeyLock";

const { wallet, passkey } = vi.hoisted(() => ({
  wallet: { current: undefined as unknown },
  passkey: { supported: vi.fn(), create: vi.fn(), open: vi.fn(), forget: vi.fn() },
}));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: wallet.current }) }));
vi.mock("@/lib/account/passkey", async (original) => ({ ...await original<object>(),
  passkeySupported: passkey.supported, createPasskey: passkey.create, openPasskey: passkey.open, forgetPasskey: passkey.forget }));

const LOCK = { version: 1 as const, id: "BwcHBwcHBwcHBwcHBwcHBw", salt: "CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk" };
const OTHER = { ...LOCK, id: "CAgICAgICAgICAgICAgICA" };
const PASSWORD = "correct horse battery";
let address = "";
const store = () => wallet.current as LockWallet;
const load = () => {
  const keyring = new Keyring();
  keyring.keyringOption.init = () => undefined;
  keyring.loadAll({ type: "sr25519", ss58Format: 88, isDevelopment: false, store: new BrowserStore() });
  wallet.current = { getPair: (a: string) => keyring.getPair(a), _keyring: keyring };
  return keyring;
};
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const open = async () => { const view = render(<KeyLock address={address} />); await press(T.title); return view; };

beforeAll(async () => { await cryptoWaitReady(); });
beforeEach(() => {
  localStorage.clear();
  for (const mock of Object.values(passkey)) mock.mockReset();
  passkey.supported.mockResolvedValue(true);
  passkey.create.mockResolvedValue(LOCK);
  passkey.open.mockResolvedValue("worked-out-by-the-passkey");
  passkey.forget.mockResolvedValue(undefined);
  address = load().addUri("//Device", "", { name: "This device" }).pair.address;
});

describe("what a person sees first", () => {
  it("is one button, and asks nothing until it is pressed", () => {
    render(<KeyLock address={address} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(passkey.supported).not.toHaveBeenCalled();
  });
  it("says what a lock does, what it does not do and what losing it means", async () => {
    await open();
    expect(screen.getByRole("heading", { name: T.title })).toHaveFocus();
    expect(screen.getByText(T.none)).toBeVisible();
    for (const text of [T.what, T.limit, T.lost]) expect(document.body).toHaveTextContent(text);
    expect(screen.queryByRole("button", { name: T.remove })).toBeNull();
  });
  it("shows nothing when the key is not in this browser", () => {
    const { container } = render(<KeyLock address="elsewhere" />);
    expect(container).toBeEmptyDOMElement();
  });
  it("offers only a password where passkeys do not work", async () => {
    passkey.supported.mockResolvedValue(false);
    await open();
    expect(await screen.findByText(T.noPasskeys)).toBeVisible();
    expect(screen.queryByRole("button", { name: T.usePasskey })).toBeNull();
    expect(screen.getByRole("button", { name: T.usePassword })).toBeEnabled();
  });
});

describe("locking with a passkey", () => {
  it("makes the passkey, then locks only after it was used once", async () => {
    await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    expect(await screen.findByText(T.created)).toBeVisible();
    expect(lockKind(store(), address)).toBe("none");
    await press(T.finish);
    expect(await screen.findByText(T.locked)).toBeVisible();
    expect(passkey.open).toHaveBeenCalledWith(LOCK, expect.any(AbortSignal));
    expect(lockKind(store(), address)).toBe("passkey");
    expect(screen.getByText(T.passkey)).toBeVisible();
    expect(passkey.forget).not.toHaveBeenCalled();
  });
  it("names the passkey after this key, so it can be told apart later", async () => {
    await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    expect(passkey.create.mock.calls[0][1]).toContain(address.slice(0, 6));
  });
  it.each([["refused", T.passkeyRefused], ["unsupported", T.passkeyUnsupported]] as const)("changes nothing when making it is %s", async (reason, text) => {
    passkey.create.mockRejectedValue(new PasskeyError(reason));
    await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(lockKind(store(), address)).toBe("none");
    expect(screen.getByRole("button", { name: T.usePasskey })).toBeEnabled();
  });
  it("changes nothing when using it is refused, and lets the person try the same one again", async () => {
    passkey.open.mockRejectedValueOnce(new PasskeyError("refused"));
    await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    await press(T.finish);
    expect(await screen.findByRole("alert")).toHaveTextContent(T.passkeyRefused);
    expect(lockKind(store(), address)).toBe("none");
    await press(T.finish);
    expect(await screen.findByText(T.locked)).toBeVisible();
    expect(passkey.create).toHaveBeenCalledTimes(1);
  });
  it("tells the device when a new passkey is given up before it locks anything", async () => {
    await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    await press(T.back);
    expect(passkey.forget).toHaveBeenCalledWith(LOCK.id);
    expect(lockKind(store(), address)).toBe("none");
  });
  it("drops an answer that comes after the panel is gone", async () => {
    let answer!: (secret: string) => void;
    passkey.open.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const view = await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    await press(T.finish);
    const signal = passkey.open.mock.calls[0][1] as AbortSignal;
    view.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => answer("late"));
    expect(lockKind(store(), address)).toBe("none");
  });
  it("replaces an older passkey only after the new one locks the key", async () => {
    store().getPair(address)!.unlock("");
    setKeyLock(store(), address, "old-secret", OTHER);
    await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    expect(passkey.forget).not.toHaveBeenCalled();
    await press(T.finish);
    await waitFor(() => expect(passkey.forget).toHaveBeenCalledWith(OTHER.id));
    expect(lockKind(store(), address)).toBe("passkey");
  });
});

describe("one step at a time", () => {
  const make = async () => { await open(); await userEvent.click(await screen.findByRole("button", { name: T.usePasskey })); };
  it("puts a keyboard on the next step, and back on the heading after it", async () => {
    await make();
    await waitFor(() => expect(screen.getByRole("button", { name: T.finish })).toHaveFocus());
    await press(T.finish);
    await screen.findByText(T.locked);
    expect(screen.getByRole("heading", { name: T.title })).toHaveFocus();
  });
  it("puts a keyboard back on the heading when a step is left", async () => {
    await make();
    await press(T.back);
    expect(screen.getByRole("heading", { name: T.title })).toHaveFocus();
  });
  it("asks for one passkey, however often the button is pressed", async () => {
    passkey.create.mockReturnValue(new Promise(() => undefined));
    await open();
    const button = await screen.findByRole("button", { name: T.usePasskey });
    act(() => { button.click(); button.click(); });
    expect(passkey.create).toHaveBeenCalledOnce();
  });
  it("tells the device when the panel goes with a new passkey that locks nothing", async () => {
    const view = await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    await screen.findByText(T.created);
    expect(passkey.forget).not.toHaveBeenCalled();
    view.unmount();
    expect(passkey.forget).toHaveBeenCalledExactlyOnceWith(LOCK.id);
  });
  it("tells the device about a passkey that was made after the panel went", async () => {
    let answer!: (made: typeof LOCK) => void;
    passkey.create.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const view = await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    view.unmount();
    await act(async () => answer(LOCK));
    expect(passkey.forget).toHaveBeenCalledExactlyOnceWith(LOCK.id);
  });
  it("keeps the passkey that locks the key when the panel goes", async () => {
    const view = await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    await press(T.finish);
    await screen.findByText(T.locked);
    view.unmount();
    expect(passkey.forget).not.toHaveBeenCalled();
  });
});

describe("leaving a passkey behind", () => {
  beforeEach(() => { store().getPair(address)!.unlock(""); setKeyLock(store(), address, "old-secret", OTHER); });
  it("forgets it when the lock is removed", async () => {
    await open();
    await press(T.remove);
    expect(await screen.findByText(T.removed)).toBeVisible();
    expect(passkey.forget).toHaveBeenCalledExactlyOnceWith(OTHER.id);
  });
  it("forgets it when a password takes its place", async () => {
    await open();
    await press(T.usePassword);
    await userEvent.type(screen.getByLabelText(T.newPassword), PASSWORD);
    await userEvent.type(screen.getByLabelText(T.repeat), PASSWORD);
    await press(T.savePassword);
    expect(await screen.findByText(T.locked)).toBeVisible();
    expect(passkey.forget).toHaveBeenCalledExactlyOnceWith(OTHER.id);
    expect(lockKind(store(), address)).toBe("password");
  });
});

describe("locking with a password", () => {
  const type = async (first: string, second = first) => {
    await press(T.usePassword);
    await userEvent.type(screen.getByLabelText(T.newPassword), first);
    await userEvent.type(screen.getByLabelText(T.repeat), second);
    await press(T.savePassword);
  };
  it("locks the key, and lets a password service save it under the key's name", async () => {
    await open();
    await press(T.usePassword);
    expect(screen.getByLabelText(T.newPassword)).toHaveAttribute("autocomplete", "new-password");
    expect(document.querySelector<HTMLInputElement>('input[autocomplete="username"]')!.value).toContain(address.slice(0, 6));
    await press(T.back);
    await type(PASSWORD);
    expect(await screen.findByText(T.locked)).toBeVisible();
    expect(lockKind(store(), address)).toBe("password");
    load();
    expect(() => store().getPair(address)!.unlock(PASSWORD)).not.toThrow();
  });
  it.each([["short", "short", T.passwordWeak], ["123456789012", "123456789012", T.passwordWeak], [PASSWORD, PASSWORD + "x", T.passwordMismatch]])(
    "refuses %s / %s and changes nothing", async (first, second, text) => {
      await open();
      await type(first, second);
      expect(screen.getByRole("alert")).toHaveTextContent(text);
      expect(lockKind(store(), address)).toBe("none");
    });
});

describe("a key that is locked now", () => {
  beforeEach(() => { store().getPair(address)!.unlock(""); setKeyLock(store(), address, PASSWORD); load(); });

  it("asks for its lock before the lock can be removed", async () => {
    await open();
    expect(screen.getByText(T.password)).toBeVisible();
    await press(T.remove);
    const prompt = await screen.findByRole("dialog", { name: UNLOCK.title });
    expect(lockKind(store(), address)).toBe("password");
    await userEvent.type(within(prompt).getByLabelText(UNLOCK.password), PASSWORD);
    await userEvent.click(within(prompt).getByRole("button", { name: UNLOCK.unlock }));
    expect(await screen.findByText(T.removed)).toBeVisible();
    expect(lockKind(store(), address)).toBe("none");
  });
  it("lets the person choose again before it asks for a new passkey", async () => {
    // Safari lets a page ask for a passkey only from a press, and the unlock used the last one.
    await open();
    await userEvent.click(await screen.findByRole("button", { name: T.usePasskey }));
    const prompt = await screen.findByRole("dialog", { name: UNLOCK.title });
    await userEvent.type(within(prompt).getByLabelText(UNLOCK.password), PASSWORD);
    await userEvent.click(within(prompt).getByRole("button", { name: UNLOCK.unlock }));
    expect(await screen.findByText(T.nowOpen)).toBeVisible();
    expect(passkey.create).not.toHaveBeenCalled();
    await press(T.usePasskey);
    expect(passkey.create).toHaveBeenCalledOnce();
  });
  it("goes straight on to a new password, which needs no press of its own", async () => {
    await open();
    await press(T.usePassword);
    const prompt = await screen.findByRole("dialog", { name: UNLOCK.title });
    await userEvent.type(within(prompt).getByLabelText(UNLOCK.password), PASSWORD);
    await userEvent.click(within(prompt).getByRole("button", { name: UNLOCK.unlock }));
    expect(await screen.findByLabelText(T.newPassword)).toBeVisible();
  });
  it("keeps the lock when the person says not now", async () => {
    await open();
    await press(T.remove);
    await userEvent.click(within(await screen.findByRole("dialog", { name: UNLOCK.title })).getByRole("button", { name: UNLOCK.notNow }));
    expect(lockKind(store(), address)).toBe("password");
    expect(screen.queryByText(T.removed)).toBeNull();
  });
});

it("says so, and leaves the key alone, when the browser cannot store the change", async () => {
  await open();
  vi.spyOn(store()._keyring, "encryptAccount").mockImplementation(() => { throw new Error("quota"); });
  await press(T.usePassword);
  await userEvent.type(screen.getByLabelText(T.newPassword), PASSWORD);
  await userEvent.type(screen.getByLabelText(T.repeat), PASSWORD);
  await press(T.savePassword);
  expect(screen.getByRole("alert")).toHaveTextContent(T.failed);
  expect(lockKind(store(), address)).toBe("none");
});
