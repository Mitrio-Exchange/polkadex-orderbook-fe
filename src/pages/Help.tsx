import { useRef, useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { HELP, HELP_TOPICS } from "@/copy/help";
import { BRAND } from "@/config/brand";
import { LEGAL } from "@/lib/routes/legal";
import { EXIT_PATH } from "@/lib/routes/appPaths";
import { TRADE, WALLET } from "@/lib/routes/wallet";

type Topic = keyof typeof HELP_TOPICS;
const destinations: Record<Topic, string> = {
  legacy: `https://${BRAND.domain}`,
  risks: LEGAL.risks, privacy: LEGAL.privacy, terms: LEGAL.terms,
  setup: WALLET.accounts, permissions: WALLET.accounts, add: WALLET.deposit,
  funds: WALLET.root, limits: TRADE.markets, waits: WALLET.activity,
  send: WALLET.withdraw, bridge: WALLET.bridge, recovery: EXIT_PATH,
};
const searchTerms: Partial<Record<Topic, string>> = {
  permissions: "permissions", recovery: "recovery", add: "deposit", send: "withdraw",
};
const topics = Object.keys(HELP_TOPICS) as Topic[];

export function Help({ ipfs }: { ipfs: boolean }) {
  const [params, setParams] = useSearchParams();
  const topic = topics.find(key => key === params.get("topic"));
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [report, setReport] = useState("");
  const [feedback, setFeedback] = useState("");
  const words = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matching = topics.filter(key => {
    if (!words.length) return !topic || key === topic;
    const { title, body, action } = HELP_TOPICS[key];
    const text = `${title} ${body} ${action} ${searchTerms[key] ?? ""}`.toLowerCase();
    return words.every(word => text.includes(word));
  });

  function showAll(event: MouseEvent<HTMLButtonElement>) {
    // The action disappears. Give keyboard users a place to continue without
    // opening the touch keyboard for visitors who tapped the button.
    if (event.detail === 0) searchInput.current?.focus();
    setSearch("");
    setParams({});
    setReport("");
    setFeedback("");
  }

  function review() {
    // Enumerate these three fields. URLs, storage, logs and typed text can all contain private data.
    setReport(JSON.stringify({ topic: topic ?? "general", hosting: ipfs ? "ipfs" : "web", browserOnline: navigator.onLine }, null, 2));
    setFeedback("");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setFeedback(HELP.copied);
    } catch {
      setFeedback(HELP.copyFailed);
    }
  }

  return <main className="standalone-page mx-auto w-full max-w-3xl space-y-6 px-4 py-8 text-text">
    <Link className="text-sm text-text underline" to="/">{HELP.home}</Link>
    <h1 className="text-2xl font-bold">{HELP.title}</h1>
    <label className="block space-y-2">
      <span className="text-sm font-semibold">{HELP.search}</span>
      <input ref={searchInput} type="search" value={search} onChange={event => setSearch(event.target.value)}
        className="block w-full rounded-lg border border-muted bg-surface px-3 py-2" />
    </label>
    {(topic || search) && <button type="button" onClick={showAll} className="text-text underline">{HELP.all}</button>}
    {!matching.length && <p role="status">{HELP.noMatch}</p>}
    <div className="space-y-3">
      {matching.map(key => {
        const answer = HELP_TOPICS[key];
        return <section key={key} className="space-y-2 rounded-xl border border-border bg-surface p-4">
          <h2 className="font-semibold">{answer.title}</h2>
          <p className="text-sm leading-relaxed">{answer.body}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {key === "recovery" && <Link to={WALLET.accounts} className="text-text underline">{HELP.restore}</Link>}
            {key === "legacy"
              ? <a href={destinations[key]} target="_blank" rel="noopener noreferrer" className="text-text underline [overflow-wrap:anywhere]">{answer.action} ({BRAND.domain})</a>
              : <Link to={destinations[key]} className="text-text underline">{answer.action}</Link>}
          </div>
        </section>;
      })}
    </div>
    <section className="space-y-3 border-t border-border pt-4">
      <button type="button" onClick={review} className="font-semibold text-text underline">{HELP.review}</button>
      {report && <>
        <p className="text-sm">{HELP.privacy}</p>
        <pre aria-label={HELP.preview} className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-surface p-3 text-sm">{report}</pre>
        <button type="button" onClick={copy} className="text-text underline">{HELP.copy}</button>
        {feedback && <p role="status">{feedback}</p>}
      </>}
    </section>
  </main>;
}
