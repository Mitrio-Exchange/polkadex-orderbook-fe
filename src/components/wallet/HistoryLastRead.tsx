import { useEffect, useState } from "react";
import { HISTORY } from "@/copy/history";

export function LastRead({ checkedAt, label = HISTORY.lastRead, hasUndated, observedDates }: {
  checkedAt: number;
  label?: string;
  hasUndated?: boolean;
  observedDates?: { earliest: string; latest: string } | null;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const iso = new Date(checkedAt).toISOString();
  const minutes = Math.max(0, Math.floor((now - checkedAt) / 60_000));
  return <p className="px-3 py-2 text-xs text-muted">
    <span>{label}</span>{" · "}<time dateTime={iso}>{HISTORY.utcTime(iso)}</time>{" · "}<span>{HISTORY.readAge(minutes)}</span>
    {observedDates && <>
      <span className="block">{HISTORY.earliestRead} <time dateTime={observedDates.earliest}>{HISTORY.utcTime(observedDates.earliest)}</time></span>
      <span className="block">{HISTORY.latestRead} <time dateTime={observedDates.latest}>{HISTORY.utcTime(observedDates.latest)}</time></span>
    </>}
    {hasUndated && <span className="block">{HISTORY.undatedOmitted}</span>}
  </p>;
}
