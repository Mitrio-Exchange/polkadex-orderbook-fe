/**
 * Is the account waiting for this device's key to be opened?
 *
 * A key with a lock is closed when the app opens in a new tab, and the account's live updates need
 * it once, to start their session. They stop for good without it. This is the one place that says
 * so, and the one place that says the key is open again, so the updates can start (story #403).
 */
type Listener = () => void;
let waiting = false;
const listeners = new Set<Listener>();
const opened = new Set<Listener>();

export const isLockedOut = (): boolean => waiting;
export const setLockedOut = (now: boolean): void => {
  if (waiting === now) return;
  waiting = now;
  listeners.forEach((listen) => listen());
};
export const onLockedOutChange = (listen: Listener): Listener => {
  listeners.add(listen);
  return () => { listeners.delete(listen); };
};

/** A person has just opened the key. Only what was waiting for it needs to start again. */
export const keyOpened = (): void => {
  if (!waiting) return;
  setLockedOut(false);
  opened.forEach((start) => start());
};
export const onKeyOpened = (start: Listener): Listener => {
  opened.add(start);
  return () => { opened.delete(start); };
};
