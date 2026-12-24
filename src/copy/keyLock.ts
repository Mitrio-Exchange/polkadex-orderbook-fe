/**
 * Locking this device's key with a passkey or a password (decision K1, #99; story #403).
 *
 * What each sentence may say (P9): a lock keeps the stored key closed until the person opens it. It
 * does not make trading risk-free, it does not cover an open page, and it is never called safe. The
 * limits on the network stay whatever the lock is.
 */
import { TERMS } from "./terms";

const device = TERMS.thisDevice.toLowerCase();

export const KEY_LOCK = {
  title: `Lock ${device}'s key`,
  what: "With a lock, the key stays closed until you open it. You do this each time you load the page.",
  limit: "It does not help while the page is open. The trade limits still count.",
  none: "This key has no lock.",
  password: "This key is locked with a password.",
  passkey: "This key is locked with a passkey.",

  usePasskey: "Use a passkey",
  passkeyHelp: "Use your face, finger or screen lock.",
  noPasskeys: "This browser cannot use passkeys here. You can use a password.",
  passkeyLabel: (address: string) => `${TERMS.thisDevice} key ${address}`,
  creating: "Follow the steps on your screen.",
  created: "The passkey is ready. Use it once now to lock the key.",
  finish: "Use it and lock the key",
  passkeyRefused: "The passkey was not used, so nothing changed. Try again.",
  passkeyUnsupported: "This passkey cannot lock a key. Nothing changed. Use a password.",

  usePassword: "Use a password",
  newPassword: "New password",
  repeat: "Type it again",
  passwordHelp: "Use at least 12 characters. Your phone or browser can save it for you.",
  passwordWeak: "Use at least 12 characters. Use words, not just numbers.",
  passwordMismatch: "The passwords do not match. Type them again.",
  savePassword: "Lock the key",

  remove: "Remove the lock",
  back: "Back",
  locked: `The key is locked. You open it each time you load the page.`,
  removed: "The lock is gone. The key opens without asking.",
  failed: "We could not change the lock. The key is as it was. Try again.",
  lost: `If you lose the lock, set up ${device} again. Your funds stay yours.`,
  openFirst: "change its lock",
  nowOpen: "The key is open. Choose a lock.",

  /* The unlock prompt for a key that a passkey locks. */
  prompt: (purpose: string) => `Use its passkey to ${purpose}.`,
  open: "Use my passkey",
  opening: "Follow the steps on your screen.",
  openFailed: "The passkey did not open the key. Try again.",
  deleted: `If you deleted the passkey, remove this key and set up ${device} again.`,
  openForBackup: "make a backup",
  openBackup: "Open the key first",
} as const;
