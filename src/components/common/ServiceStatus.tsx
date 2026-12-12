import { useEffect, useState } from "react";
import { activeNetwork } from "@/config/activeNetwork";
import { SHELL } from "@/copy/shell";

const messages = SHELL.serviceIncidents;
const names = Object.keys(messages) as (keyof typeof messages)[];
const freshFor = 300_000;

function readStatus(raw: unknown) {
  if (!raw || typeof raw !== "object") throw Error();
  const record = raw as Record<string, unknown>;
  const { checkedAt, services } = record;
  const age = Date.now() - Number(checkedAt);
  if (record.schema !== 1 || record.genesisHash !== activeNetwork.genesisHash ||
      record.venueId !== activeNetwork.venueId || typeof checkedAt !== "number" ||
      !Number.isSafeInteger(checkedAt) || age < -5_000 || age >= freshFor ||
      !services || typeof services !== "object") throw Error();
  const notices = new Set<string>();
  for (const name of names) {
    const state = (services as Record<string, unknown>)[name];
    if (state === "up") continue;
    if (state === "unknown") notices.add(SHELL.statusUnknown);
    else if (state === "down") notices.add(messages[name]);
    else throw Error();
  }
  return { checkedAt, notices: [...notices] };
}

export function ServiceStatus({ historyShown = false }: { historyShown?: boolean }) {
  const url = import.meta.env.VITE_STATUS_FEED_URL;
  const [notices, setNotices] = useState<string[]>([]);
  useEffect(() => {
    if (!url) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    let expiry: ReturnType<typeof setTimeout>;
    let request: AbortController;
    const refresh = async () => {
      request = new AbortController();
      const deadline = setTimeout(() => request.abort(), 5_000);
      try {
        const response = await fetch(url, { credentials:"omit", redirect:"error", cache:"no-store",
          referrerPolicy:"no-referrer", signal:request.signal });
        if (!response.ok) throw Error();
        const { notices, checkedAt } = readStatus(await response.json());
        if (!closed) {
          setNotices(notices);
          clearTimeout(expiry);
          expiry = setTimeout(() => setNotices([SHELL.statusUnknown]), checkedAt + freshFor - Date.now());
        }
      } catch {
        if (!closed) setNotices([SHELL.statusUnknown]);
      } finally {
        clearTimeout(deadline);
        if (!closed) timer = setTimeout(refresh, 60_000);
      }
    };
    void refresh();
    return () => { closed = true; request.abort(); clearTimeout(timer); clearTimeout(expiry); };
  }, [url]);
  if (!url || !notices.length) return null;
  const checkHistory = notices.includes(messages.gateway) || notices.includes(messages.rpc);
  return <div role="status" className="w-full border-b border-border bg-surface px-4 py-2 text-center text-sm">
    {notices.map(notice => <p key={notice}>{notice}</p>)}
    {checkHistory && !historyShown && <p>{SHELL.checkHistory}</p>}
  </div>;
}
