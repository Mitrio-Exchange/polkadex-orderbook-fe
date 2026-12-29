import { LEGACY_COLLECTED_NOTICE, LEGACY_EXPIRED_NOTICES, LEGACY_FAILED_NOTICE, TRANSFER_STATUS } from "@/copy/transferStatus";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { scopedKey } from "@/config/activeNetwork";
import { additionalNotifications } from "./notifications";
import { pruneStoredNotifications } from "./pruneStored";
import * as T from "./types";
import * as C from "./constants";
import { parseStoredList } from "./notificationStore";

export const selectNotifications = (
  allNotifications: T.Notification[]
): T.Notification[] => allNotifications?.sort((a, b) => b.date - a.date);

export const selectNotificationsAlert = (
  allNotifications: T.Notification[]
): T.Notification[] =>
  allNotifications
    ?.sort((a, b) => a.date - b.date)
    .filter((value) => !value.active);

/**
 * Ids of static announcements the user has dismissed.
 *
 * Announcements live in code (see ./notifications.ts) rather than in storage,
 * so getNotifications() has to decide each load whether to inject them. It used
 * "is this id absent from localStorage?" as the test - but a *deleted*
 * announcement is also absent, so deleting one re-injected it on the next read.
 * Dismissal has to be recorded somewhere it cannot be confused with never
 * having been seen.
 */
const getDismissedAnnouncements = (): string[] => {
  try {
    const raw = localStorage.getItem(C.DISMISSEDANNOUNCEMENTSNAME);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // Corrupt value: treat as "nothing dismissed" rather than throwing inside a
    // reducer, which would take the whole settings provider down.
    return [];
  }
};

const dismissAnnouncements = (ids: string[]) => {
  if (!ids.length) return;
  const next = Array.from(new Set([...getDismissedAnnouncements(), ...ids]));
  localStorage.setItem(C.DISMISSEDANNOUNCEMENTSNAME, JSON.stringify(next));
};

/**
 * Announcements fetched from /api/announcements at runtime.
 *
 * Module-level rather than passed through every call because getNotifications()
 * is invoked from inside the reducer, which has no access to component state.
 * The reducer already performs localStorage side effects, so this is consistent
 * with how the rest of this module works.
 */
let remoteAnnouncements: T.Notification[] = [];

export const setRemoteAnnouncements = (list: T.Notification[]) => {
  remoteAnnouncements = list;
};

/**
 * Every announcement the client knows about, from code and from the API.
 *
 * Both sources need the same treatment: injected on read, dismissible by id.
 * `additionalNotifications` is empty by default now - runtime JSON is the
 * intended mechanism - but it still works for anything that must ship with the
 * bundle.
 */
const allAnnouncements = (): T.Notification[] => [
  ...additionalNotifications,
  ...remoteAnnouncements,
];

export const notificationKey = (account: string) => scopedKey(C.DEFAULTNOTIFICATIONNAME) + ":" + account;

export const getNotifications = (account = ""): T.Notification[] => {
  // Never throws: a corrupt stored value used to stop the app rendering. Non-object
  // entries are dropped here, before the `e.message` reads below can throw on them.
  let localNotifications: T.Notification[] = parseStoredList(
    localStorage.getItem(notificationKey(account))
  ).filter(
    (e): e is T.Notification => !!e && typeof e === "object"
  );

  const dismissed = getDismissedAnnouncements();

  localNotifications = pruneStoredNotifications(
    // The retired pre-2026-08 code WROTE its hardcoded announcement into this
    // storage, so a browser that ever ran it keeps resurrecting the entry from
    // its own cache - weeks after code, bundle and runtime feed were all clean.
    // Stored "Announcements" survive only while still published and not
    // dismissed; General entries (user history) are never pruned.
    localNotifications,
    allAnnouncements().map((n) => n.id),
    dismissed
  )
    .filter((e) => e.message && e.category && e.description)
    .map(n => {
      if (n.category !== "General") return n;
      const withdrawal = n.href === historyLink(HISTORY_TAB.withdrawals);
      if (n.type === "Error" && n.description === LEGACY_FAILED_NOTICE &&
          (withdrawal || n.href === historyLink(HISTORY_TAB.deposits))) {
        return { ...n, description: TRANSFER_STATUS.failed };
      }
      if (!withdrawal) return n;
      if (n.description === LEGACY_COLLECTED_NOTICE) return { ...n, type: "Information" as const, description: TRANSFER_STATUS.collected };
      if (LEGACY_EXPIRED_NOTICES.includes(n.description)) return { ...n, description: TRANSFER_STATUS.expired };
      return n;
    })
    .sort((a, b) => b.date - a.date);
  const seen = new Set(localNotifications.map((n) => n.id));

  const filteredAdditionalNotifications = allAnnouncements().filter(
    (e) => !seen.has(e.id) && !dismissed.includes(e.id)
  );

  return filteredAdditionalNotifications.concat(localNotifications);
};

export const setNotifications = (notifications: T.Notification[], account = "") => {
  localStorage.setItem(
    notificationKey(account),
    JSON.stringify(notifications)
  );
};

// Match the displayed snapshot against a fresh read. An ID can occur on
// unrelated legacy rows. The read flag can change in another tab and does
// not change which event this is.
// Compare the stored values even if a malformed field (such as a link)
// was parsed into a new object on the second read.
function eventKey({ id, date, type, message, description, category, href }: T.Notification) {
  return JSON.stringify({ id, date, type, message, description, category, href });
}

// Announcements are dismissed by publication ID. The feed can also
// contain General items, where a local event may reuse a published ID.
function isPublished(item: T.Notification, key: string) {
  return allAnnouncements().some(published => item.category === "Announcements"
    ? published.id === item.id
    : eventKey(published) === key);
}

export function updateNotificationSelection(
  { account, members }: T.NotificationSelection,
  action: "read" | "dismiss"
): T.Notification[] {
  const pending = members.map(eventKey);
  const dismissed: string[] = [];
  const next: T.Notification[] = [];
  for (const item of getNotifications(account)) {
    const key = eventKey(item);
    const match = pending.indexOf(key);
    if (match < 0) {
      next.push(item);
      continue;
    }
    pending.splice(match, 1);
    if (action === "read") next.push({ ...item, active: false });
    else if (isPublished(item, key)) dismissed.push(item.id);
  }
  // A published announcement would otherwise come back on the next read.
  dismissAnnouncements(dismissed);
  setNotifications(next, account);
  return next;
}

/**
 * "Clear all" - and it now genuinely clears all.
 *
 * This used to keep everything whose category was not "General":
 *
 *   getNotifications().filter((e) => e.category !== "General")
 *
 * "Announcements" is the only other category in use, and its only member was a
 * hardcoded announcement - so the carve-out did nothing except make the one
 * notification a user most wanted rid of the one thing Clear could not touch.
 * Combined with the re-injection above, it was unremovable by any route in the
 * UI.
 */
export const removeAllNotifications = (account = "") => {
  dismissAnnouncements(allAnnouncements().map((n) => n.id));
  setNotifications([], account);
};
