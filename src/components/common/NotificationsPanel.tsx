import { SHELL } from "@/copy/shell";
import { Fragment, useMemo, useState } from "react";
import { noticeParts } from "@/lib/notify/noticeParts";
import { Link } from "react-router-dom";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import {
  RiNotification3Line,
  RiCheckDoubleLine,
  RiCloseLine,
} from "@remixicon/react";

import { Button, cn } from "@/ui";
import { DialogPanel } from "@/ui/DialogPanel";
import {
  buildLog,
  unreadCount,
  badgeLabel,
  entryKey,
  relativeTime,
  EMPTY_LOG_MESSAGE,
  type LogEntry,
  type LogGroup,
  type LogTone,
} from "@/lib/notify/notificationLog";

/**
 * The notifications centre (E12-S7).
 *
 * WHY THIS IS A UI STORY AND NOTHING ELSE. The store, the persistence and the
 * producers all already exist in `src/core`: the subscription provider
 * has been pushing fills, cancellations, transfers and claims into
 * `onPushNotification` the whole time, and it persists across reloads. Nothing
 * rendered it. That is the third instance of this exact shape in this app -
 * the favourite-market star toggled a value nothing called, and withdrawn funds
 * were claimable by a provider that was never mounted.
 *
 * WHAT IT IS FOR, IN ONE SENTENCE. Learnings 4.3: traders watch the book, not
 * the corner of the screen. A toast is necessary and not sufficient, because it
 * is gone in four seconds and gone entirely if the tab was in the background.
 * This is where it still is afterwards.
 *
 * Two-channel duplicates, and lists stored by older versions, are handled in
 * `lib/notify/notificationLog.ts`. The store's own id and ordering defects were
 * fixed at the source on 2026-10-02 (`core/.../settings/notificationStore.ts`).
 */
export function NotificationsPanel() {
  const {
    notifications,
    onReadNotification,
    onReadAllNotifications,
    onRemoveNotification,
    onClearNotifications,
  } = useSettingsProvider();

  const [open, setOpen] = useState(false);

  const entries = useMemo(() => buildLog(notifications), [notifications]);
  // Keep the single-ID action for unambiguous rows. A grouped row or a
  // reused legacy ID needs its exact members from this render.
  const target = ({ id, sourceIndexes }: LogGroup) =>
    id && sourceIndexes.length === 1 && notifications[sourceIndexes[0]]?.id === id &&
    notifications.filter(n => n?.id === id).length === 1
      ? id : sourceIndexes;
  const unread = unreadCount(entries);
  const badge = badgeLabel(unread);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        /*
          The count is IN the accessible name, not only in the badge. A badge is
          a coloured dot to a screen reader; "Notices, 3 unread" is the
          same information the sighted user gets from looking at it.
        */
        aria-label={
          unread > 0 ? SHELL.noticesUnread(unread) : SHELL.noticesRead
        }
        aria-expanded={open}
        className="flex items-center justify-center gap-[4px] min-w-[44px] min-h-[44px] rounded-lg text-muted hover:text-text hover:bg-surface-2 transition"
      >
        <RiNotification3Line className="w-[20px] h-[20px]" />
        {badge && (
          <span
            aria-hidden="true"
            className="min-w-4 min-h-4 px-[4px] grid place-items-center rounded-full bg-attention text-on-attention text-xs font-bold"
          >
            {badge}
          </span>
        )}
      </button>

      {open && (
        <>
          {/*
            A full-viewport click-catcher, so clicking anywhere closes the
            panel. Sits BELOW the panel in z-order and is not focusable, so it
            cannot swallow a click meant for a row - the mistake that made a
            consent checkbox untickable in OFE (learnings 7.4a) was a listener
            at the document root, and this is deliberately not that: it is an
            element in the tree, at a z-index the panel beats.
          */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          {/* Anchoring to the bell pushes the panel offscreen when wallet text grows. */}
          <DialogPanel label={SHELL.notices} onClose={() => setOpen(false)}
            className="fixed right-[16px] top-[64px] w-80 max-w-[calc(100vw-32px)] max-h-[calc(100dvh-80px)] z-50 bg-surface border border-border rounded-xl shadow-2xl overflow-y-auto [overflow-wrap:anywhere]"
          >
            <div className="flex flex-wrap items-center justify-between px-[16px] py-[12px] border-b border-border">
              <span className="text-sm font-bold">{SHELL.notices}</span>
              <div className="flex items-center gap-1">
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={onReadAllNotifications}
                    aria-label={SHELL.markAllRead}
                    title={SHELL.markAllRead}
                    className="grid place-items-center w-[44px] h-[44px] rounded-lg text-muted hover:text-text hover:bg-surface-2"
                  >
                    <RiCheckDoubleLine className="w-[16px] h-[16px]" />
                  </button>
                )}
                <button
                  type="button"
                  autoFocus
                  onClick={() => setOpen(false)}
                  aria-label={SHELL.closeNotices}
                  className="grid place-items-center w-[44px] h-[44px] rounded-lg text-muted hover:text-text hover:bg-surface-2"
                >
                  <RiCloseLine className="w-[16px] h-[16px]" />
                </button>
              </div>
            </div>

            {entries.length === 0 ? (
              /* Learnings 5.3: an empty state names the reason. */
              <p className="px-[16px] py-[24px] text-xs text-muted leading-relaxed">
                {EMPTY_LOG_MESSAGE}
              </p>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {entries.map((entry, i) => (
                    <Row
                      key={entryKey(entry, i)}
                      entry={entry}
                      position={i + 1}
                      total={entries.length}
                      onRead={() => onReadNotification(target(entry))}
                      onRemove={() => onRemoveNotification(target(entry))}
                      onNavigate={() => setOpen(false)}
                    />
                  ))}
                </ul>
                <div className="px-[16px] py-[12px] border-t border-border">
                  <Button variant="ghost" full className="min-h-[44px]" onClick={onClearNotifications}>
                    {SHELL.clearNotices}
                  </Button>
                </div>
              </>
            )}
          </DialogPanel>
        </>
      )}
    </div>
  );
}

const TONE_DOT: Record<LogTone, string> = {
  Success: "bg-success",
  Error: "bg-failure",
  Attention: "bg-attention",
  Loading: "bg-attention",
  Information: "bg-info",
};

function noticeText(text: string) {
  return noticeParts(text).map((part, index) => (
    <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>
  ));
}

function Row({
  entry,
  position,
  total,
  onRead,
  onRemove,
  onNavigate,
}: {
  entry: LogEntry;
  position: number;
  total: number;
  onRead: () => void;
  onRemove: () => void;
  onNavigate: () => void;
}) {
  const when = relativeTime(entry.date);
  // Use the visible list order, including rows without links or read buttons.
  // Two fills can have identical titles and a grouped notice is one row.
  const actionName = (action: string) => SHELL.noticeAction(action, entry.message, position, total);

  return (
    <li className={cn("px-[16px] py-[12px] flex gap-[12px]", entry.active && "bg-surface-2/40")}>
      <span
        aria-hidden="true"
        className={cn("w-1.5 h-1.5 rounded-full mt-1.5 shrink-0", TONE_DOT[entry.tone])}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-[8px]">
          <span className="text-xs font-semibold">{noticeText(entry.message)}</span>
          {/* The collapse is shown, not hidden - see notificationLog.ts. */}
          {entry.count > 1 && (
            <span className="text-xs text-muted shrink-0">x{entry.count}</span>
          )}
        </div>
        {entry.description && (
          <p className="text-xs text-muted mt-0.5 break-words [text-wrap:pretty]">{noticeText(entry.description)}</p>
        )}
        <div className="flex flex-wrap items-center gap-[12px] mt-1">
          {/* No time at all when the timestamp did not survive storage, rather
              than a plausible wrong one. */}
          {when && <span className="text-xs text-muted">{when}</span>}
          {entry.href && (
            <Link
              to={entry.href}
              aria-label={actionName(SHELL.openNotice)}
              onClick={() => {
                onRead();
                onNavigate();
              }}
              className="text-xs text-text underline"
            >
              {SHELL.openNotice}
            </Link>
          )}
          {entry.active && (
            <button
              type="button"
              aria-label={actionName(SHELL.readNotice)}
              onClick={onRead}
              className="text-xs text-muted hover:text-text hover:underline"
            >
              {SHELL.readNotice}
            </button>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={SHELL.dismissNotice(entry.message)}
        className="grid place-items-center w-[44px] h-[44px] shrink-0 rounded text-muted hover:text-text"
      >
        <RiCloseLine className="w-[16px] h-[16px]" />
      </button>
    </li>
  );
}
