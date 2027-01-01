import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DEMO as T } from "@/copy/demo";
import { TRADE } from "@/lib/routes/wallet";
import { Button, Card, Field, Input, Select } from "@/ui";
import {
  COINS, PRACTICE_PRICE, display, initialDemo, isTrade, outcomesFor, quantity, quoteDemo, readDemo, runDemo,
  type Action, type DemoCoin, type DemoCommand, type DemoState, type Outcome, type Request,
} from "@/lib/demo/venue";

const key = "orderbook.demo.v1";

function start() {
  try {
    return { session: readDemo(sessionStorage.getItem(key)), saved: true };
  } catch {
    return { session: readDemo(null), saved: false };
  }
}

function Balances({ state }: { state: DemoState }) {
  const columns = [T.ready, T.held, T.wallet, T.total];
  return <Card className="practice-funds p-[12px] sm:p-[24px]">
    <table className="w-full text-right text-sm">
      <caption className="pb-4 text-left text-lg font-semibold">{T.balances}</caption>
      <thead className="text-xs text-muted"><tr>
        {[T.coin, ...columns].map((heading, i) =>
          <th scope="col" key={heading} className={i === 0 ? "text-left" : "pl-2"}>{heading}</th>)}
      </tr></thead>
      <tbody>{COINS.map(coin => {
        const held = state.waiting.reduce((sum, order) => order.coin === coin ? sum + order.held : sum, 0n);
        const ready = state.ready[coin];
        const wallet = state.wallet[coin];
        return <tr key={coin} className="border-b border-border last:border-0">
          <th scope="row" className="py-3 text-left">{coin}</th>
          {[ready, held, wallet, ready + held + wallet].map((units, i) =>
            <td key={i} className="pl-2 font-mono tabular-nums">
              <span aria-hidden="true" data-label={columns[i]} />{display(units)}
            </td>)}
        </tr>;
      })}</tbody>
    </table>
  </Card>;
}

export function Demo() {
  const [{ session, saved }, setPractice] = useState(start);
  const [action, setAction] = useState<Action>("add");
  const [coin, setCoin] = useState<DemoCoin>("USDT");
  const [amount, setAmount] = useState("");
  const [outcome, setOutcome] = useState<Outcome>("fill");
  const [review, setReview] = useState<{ request: Request; summary: string } | null>(null);
  // Keep each refusal distinct so repeating a preview returns focus even for identical text.
  const [failure, setFailure] = useState<{ error: string } | null>(null);

  const banner = useRef<HTMLElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  const focusAfterReview = useRef<"amount" | "result" | null>(null);

  useLayoutEffect(() => {
    if (failure && result.current) {
      // On a short screen the enlarged banner can exceed the form's usual scroll margin.
      const alert = result.current;
      if (banner.current) alert.style.scrollMarginTop = `${banner.current.getBoundingClientRect().height + 5}px`;
      alert.focus({ preventScroll: true });
      alert.scrollIntoView?.({ block: "start" });
    } else if (review) reviewHeading.current?.focus();
    else if (focusAfterReview.current === "amount") form.current?.querySelector("input")?.focus();
    else if (focusAfterReview.current === "result") result.current?.focus();
    focusAfterReview.current = null;
  }, [review, failure]);

  function persist(state: DemoState, events: DemoCommand[]) {
    let stored = false;
    try {
      sessionStorage.setItem(key, JSON.stringify(events));
      stored = true;
    } catch { /* In-memory practice can continue in this tab. */ }
    setPractice({ session: { state, events }, saved: stored });
  }

  function choose(next: Action) {
    if (action === next) return;
    setAction(next);
    setCoin(next === "sell" || next === "send" ? COINS[0] : "USDT");
    setOutcome("fill");
    setAmount("");
    setFailure(null);
  }

  function preview() {
    if (!session) return;
    const request = { action, amount, coin, outcome };
    const q = quoteDemo(session.state, request);
    if (!q.ok) { setFailure(q); return; }
    const spent = quantity(q.spent, q.from);
    const summary = action === "add" ? T.addReview(spent) : action === "send" ? T.sendReview(spent)
      : T.tradeReview(spent, quantity(q.received, q.to));
    setReview({ request, summary });
    setFailure(null);
  }

  function commit(command: DemoCommand) {
    if (!session) return;
    const next = runDemo(session.state, command);
    if (review) focusAfterReview.current = "result";
    setReview(null);
    if (!next.ok) {
      setOutcome("fill");
      setFailure(next);
      return;
    }
    persist(next.state, [...session.events, command]);
    setFailure(null);
    setAmount("");
    setOutcome("fill");
  }

  return <div className="min-h-screen bg-bg text-text [overflow-wrap:anywhere]">
    <header ref={banner} className="sticky top-0 z-10 border-b border-border bg-surface">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-[8px] px-[12px] py-[12px]">
        <span className="rounded-md bg-info/15 px-[8px] py-[4px] text-[length:min(1rem,14vw)] font-semibold text-text">{T.label}</span>
        <Link to={TRADE.markets} className="text-[length:min(0.875rem,13vw)] font-semibold text-text underline trade-focus">{T.leave}</Link>
      </div>
    </header>
    <main className="mx-auto flex max-w-4xl flex-col gap-5 px-[12px] py-6">
      <div><h1 className="text-[length:min(1.5rem,22vw)] font-bold leading-tight">{T.title}</h1><p className="mt-1 text-muted">{T.intro}</p></div>
      {!saved && <p role="alert">{T.memory}</p>}
      {!session ? <Card className="space-y-3 p-5"><p role="alert">{T.badSave}</p>
        <Button onClick={() => persist(initialDemo(), [])}>{T.newDemo}</Button></Card>
      : <>
        <Balances state={session.state} />
        <Card className="practice-form space-y-4 p-[12px] sm:p-[24px]">
          <p className="text-sm text-muted">{T.price(COINS[0], `${PRACTICE_PRICE} ${COINS[1]}`)}</p>
          <form ref={form} hidden={!!review || session.state.pending} onSubmit={e => { e.preventDefault(); preview(); }}>
            <div role="group" aria-label={T.actionGroup} className="mb-4 flex flex-wrap gap-[8px]">
              {(["add", "buy", "sell", "send"] as const).map(item =>
                <Button type="button" variant={action === item ? "secondary" : "ghost"} key={item}
                  className={`practice-task trade-focus min-h-[44px] ${action === item ? "underline" : ""}`}
                  aria-pressed={action === item} onClick={() => choose(item)}>{T.actions[item]}</Button>)}
            </div>
            {!isTrade(action) && <Field label={T.coin}><Select value={coin} onChange={e => {
              setCoin(e.target.value as DemoCoin);
              setAmount("");
              setFailure(null);
            }}>{COINS.map(c => <option key={c}>{c}</option>)}</Select></Field>}
            <Field label={T.amount(coin)} hint={action === "buy" ? T.budget : undefined}>
              <Input inputMode="decimal" value={amount} onChange={e => { setAmount(e.target.value); setFailure(null); }} />
            </Field>
            <details className="mb-4 text-sm"><summary className="mb-2 cursor-pointer text-muted">{T.settings}</summary>
              <Field label={T.result}><Select value={outcome} onChange={e => { setOutcome(e.target.value as Outcome); setFailure(null); }}>
                {outcomesFor(action).map(value => <option key={value} value={value}>{T.outcomes[value]}</option>)}
              </Select></Field>
            </details>
            <Button type="submit">{T.review}</Button>
          </form>
          {review && <div className="space-y-3">
            <h2 ref={reviewHeading} tabIndex={-1} className="font-semibold">{T.reviewTitle}</h2><p>{review.summary}</p>
            <div className="flex flex-wrap gap-2"><Button onClick={() => commit(review.request)}>
              {isTrade(review.request.action) ? T.confirmTrade : T.confirmTransfer}
            </Button><Button variant="secondary" onClick={() => { focusAfterReview.current = "amount"; setReview(null); }}>{T.back}</Button></div>
          </div>}
          {failure && <p ref={result} tabIndex={-1} role="alert" className="text-failure">{failure.error}</p>}
          {!failure && !review && (session.state.last || session.state.pending) && <p ref={result} tabIndex={-1} role="status">
            {session.state.pending ? T.lost : session.state.last}
          </p>}
          {session.state.pending && <Button onClick={() => commit({ action: "check" })}>{T.check}</Button>}
        </Card>
        {session.state.waiting.length > 0 && <Card className="space-y-3 p-5">
          <h2 className="font-semibold">{T.waitingTitle}</h2>
          {session.state.waiting.map(order => <div key={order.id} className="flex items-center justify-between gap-2">
            <span>{quantity(order.held, order.coin)}</span>
            <Button size="sm" variant="secondary" disabled={!!review || session.state.pending}
              onClick={() => commit({ action: "cancel", id: order.id })}>{T.cancel}</Button>
          </div>)}
        </Card>}
      </>}
    </main>
  </div>;
}
