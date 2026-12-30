import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { HELP, HELP_TOPICS } from "@/copy/help";
import { BRAND } from "@/config/brand";
import { LEGAL } from "@/lib/routes/legal";
import { EXIT_PATH } from "@/lib/routes/appPaths";
import { TRADE, WALLET } from "@/lib/routes/wallet";

type Topic = keyof typeof HELP_TOPICS;
type SupportFields = {
  topic: Topic | "general";
  hosting: "ipfs" | "web";
  browserOnline: boolean;
};
type Review = { fields: SupportFields; feedback: "copying" | "copied" | "copyFailed" | null };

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
  const [report, setReport] = useState<Review | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const fields = report?.fields;
  const feedback = report?.feedback;
  const text = JSON.stringify(fields, null, 2);

  useEffect(() => {
    if (!report) return;
    if (report.feedback === null) {
      if (details.current) details.current.open = false;
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView?.({ block: "start" });
    } else if (report.feedback === "copyFailed" && details.current) {
      // Synchronous refusals can repeat without a separate pending render.
      details.current.open = true;
    }
  }, [report]);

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
    setReport(null);
  }

  function review() {
    // Enumerate these three fields. URLs, storage, logs and typed text can all contain private data.
    setReport({
      fields: { topic: topic ?? "general", hosting: ipfs ? "ipfs" : "web", browserOnline: navigator.onLine },
      feedback: null,
    });
  }

  async function copy() {
    if (!fields || feedback === "copying") return;
    setReport({ fields, feedback: "copying" });
    // A new review can replace this one while the browser asks for permission.
    try {
      await navigator.clipboard.writeText(text);
      setReport(current => current?.fields === fields ? { fields, feedback: "copied" } : current);
    } catch {
      setReport(current => current?.fields === fields ? { fields, feedback: "copyFailed" } : current);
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
      {fields && <div className="space-y-3 rounded-xl border border-border bg-surface p-4 [overflow-wrap:anywhere]">
        <h2 ref={heading} tabIndex={-1} className="scroll-mt-4 font-semibold">{HELP.support}</h2>
        <p className="text-sm text-muted">{HELP.privacy}</p>
        <dl className="grid gap-3 text-sm">
          <div>
            <dt className="text-muted">{HELP.topic}</dt>
            <dd className="font-semibold">{fields.topic === "general" ? HELP.general : HELP_TOPICS[fields.topic].title}</dd>
          </div>
          <div>
            <dt className="text-muted">{HELP.site}</dt>
            <dd className="font-semibold">{HELP[fields.hosting]}</dd>
          </div>
          <div>
            <dt className="text-muted">{HELP.connection}</dt>
            <dd className="font-semibold">{fields.browserOnline ? HELP.online : HELP.offline}</dd>
          </div>
        </dl>
        <button type="button" onClick={copy} aria-disabled={feedback === "copying"}
          className="font-semibold text-text underline aria-disabled:cursor-wait">{HELP.copy}</button>
        {feedback && <p role="status" className="text-sm">{HELP[feedback]}</p>}
        <details ref={details} className="border-t border-border pt-2">
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-text underline trade-focus">{HELP.exact}</summary>
          <textarea aria-label={HELP.preview} readOnly rows={5} value={text} spellCheck={false}
            className="block w-full rounded-lg bg-bg p-2 text-sm [field-sizing:content] trade-focus" />
        </details>
      </div>}
    </section>
  </main>;
}
