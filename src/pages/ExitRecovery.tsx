import { HelpLink } from "@/components/common/HelpLink";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { exitLedgerPath } from "@/venue/exit";
import { exitNetwork } from "@/config/exit";
import { EXIT_RECOVERY as T } from "@/copy/exitRecovery";
import { EXIT_STATUS } from "@/copy/exitStatus";
import { aboutTime } from "@/copy/wait";
import { exitCoinText, type ExitCoin } from "@/core/utils/orderbookService/venue/exitCoin";
import { unitsText } from "@/core/utils/orderbookService/venue/units";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { ExitGateError, prepareExit, quoteExit, readExitGate, submitExit, type ExitPlan, type ExitQuote } from "@/core/utils/orderbookService/venue/exitRecovery";
import type { ExitResult } from "@/core/utils/orderbookService/venue/exitReceipt";
import { exitWallets } from "@/core/utils/orderbookService/venue/exitSigner";
import { exitUnavailable, type ExitStatus } from "@/core/utils/orderbookService/venue/exitStatus";
import { Button, Card } from "@/ui";

export function ExitRecovery() {
  const [gate, setGate] = useState<ExitStatus>();
  const [account, setAccount] = useState("");
  const [file, setFile] = useState<File>();
  const [plans, setPlans] = useState<ExitPlan[]>();
  const [quote, setQuote] = useState<ExitQuote>();
  const [wallets, setWallets] = useState<string[]>([]);
  const [wallet, setWallet] = useState("");
  const [result, setResult] = useState<ExitResult>();
  const [paidCoin, setPaidCoin] = useState<ExitCoin & { asset: string } | null>(null);
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController>();

  function clear() {
    active.current?.abort();
    active.current = undefined;
    setBusy(false);
    setPlans(undefined);
    setQuote(undefined);
    setWallet("");
    setResult(undefined);
    setIssue("");
  }

  async function run<V>(work: (signal: AbortSignal) => Promise<V>, done: (value: V) => void, failed: () => void) {
    if (active.current) return;
    const task = new AbortController();
    active.current = task;
    setBusy(true);
    setIssue("");
    try {
      const value = await work(task.signal);
      if (!task.signal.aborted) done(value);
    } catch (error) {
      if (task.signal.aborted) return;
      if (error instanceof ExitGateError) {
        setGate(error.status);
        setQuote(undefined);
        setPlans(undefined);
      } else failed();
    } finally {
      if (active.current === task) {
        active.current = undefined;
        setBusy(false);
      }
    }
  }

  function refresh() {
    clear();
    setFile(undefined);
    setGate(undefined);
    void run(signal => readExitGate(exitNetwork, signal), setGate, () => setGate(exitUnavailable(null)));
  }
  useEffect(() => {
    refresh();
    return () => active.current?.abort();
  }, []);

  // The retry button disappears during the read. Follow its result only while
  // the visitor has not moved on to a different control.
  const gateMessage = useRef<HTMLParagraphElement>(null);
  const followRetry = useRef(false);

  function checkAgain(event: MouseEvent<HTMLButtonElement>) {
    followRetry.current = document.activeElement === event.currentTarget;
    refresh();
  }

  useLayoutEffect(() => {
    if (!followRetry.current) return;
    if (document.activeElement === document.body) gateMessage.current?.focus();
    if (gate) followRetry.current = false;
  }, [gate]);

  function findCoins() {
    setPlans(undefined);
    void run(signal => prepareExit(exitNetwork, account, file && (async () => new Uint8Array(await file.arrayBuffer())), signal),
      setPlans, () => setIssue(T.invalid));
  }

  function review(plan: ExitPlan) {
    void run(signal => quoteExit(exitNetwork, plan, signal), checked => {
      setQuote(checked);
      setWallets(exitWallets());
      setWallet("");
    }, () => { setPlans(undefined); setIssue(T.noQuote); });
  }

  function sign() {
    if (!quote || !wallet) return;
    void run(signal => submitExit(exitNetwork, quote, wallet, signal), receipt => {
      setPaidCoin(quote.plan.coin ? { ...quote.plan.coin, asset: quote.plan.args.asset } : null);
      setResult(receipt);
      setQuote(undefined);
      setPlans(undefined);
    }, () => {
      setQuote(undefined);
      setPlans(undefined);
      setIssue(T.changed);
    });
  }
  const field = "block w-full mt-1 rounded-lg border border-border bg-bg p-3 text-text";
  return <main className="standalone-page min-h-dvh bg-bg text-text px-4 py-10">
    <div className="mx-auto max-w-xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{T.title}</h1>
        <p className="text-muted">{T.intro}</p>
      </header>
      <Card className="space-y-4 p-5">
        {!gate && <p ref={gateMessage} tabIndex={-1} role="status">{T.checking}</p>}
        {gate && gate.state !== "open" && <>
          <div role="status" className="space-y-2">
            <p ref={gateMessage} tabIndex={-1}>{gate.reason}</p>
            {gate.state === "closed" && gate.opensAt != null && gate.opensInMs !== undefined && <p>{T.waitTime(aboutTime(gate.opensInMs))}</p>}
          </div>
          {gate.state === "closed" && gate.opensAt != null && <p className="text-sm text-muted">{T.wait(String(gate.opensAt))}</p>}
          <Button onClick={checkAgain}>{T.again}</Button>
        </>}
        {gate?.state === "open" && <section className="space-y-4" hidden={!!quote || !!result}>
          <p ref={gateMessage} tabIndex={-1}>{EXIT_STATUS.open}</p>
          <form className="space-y-4" onSubmit={e => {e.preventDefault(); findCoins();}}>
            <label className="block">{T.address}
              <input className={field} value={account} spellCheck={false} autoComplete="off"
                onChange={e => {clear(); setAccount(e.target.value);}} />
            </label>
            <label className="block">{T.ledger}
              <input type="file" className={field} aria-describedby="ledger-hint"
                onChange={e => {clear(); setFile(e.target.files?.[0]);}} />
            </label>
            <p id="ledger-hint" className="text-sm text-muted">{T.fileHint} <code className="break-all">{exitLedgerPath(gate.snapshotId)}</code></p>
            <Button type="submit" disabled={!account.trim() || busy}>{T.find}</Button>
          </form>
          {busy && <p role="status">{T.checking}</p>}
          {plans && (plans.length === 0 ? <p role="status">{T.empty}</p> : <section className="space-y-3">
            <h2 className="font-semibold">{T.checked}</h2>
            {plans.map(plan => <Button className="mr-2" key={plan.args.asset} variant="secondary" disabled={busy}
              onClick={() => review(plan)}>{T.review(plan.coin ? T.named(plan.coin.symbol, plan.args.asset) : plan.args.asset)}</Button>)}
          </section>)}
          {plans && <p className="text-sm text-muted"><span>{T.sends}</span>{" "}
            <Link className="text-text underline" target="_blank" rel="noopener" to={historyLink(HISTORY_TAB.withdrawals)}>{T.sendsLink}</Link>{" "}{T.sendsNote}</p>}
        </section>}
        {quote && <>
          <h2 className="text-lg font-semibold">{T.reviewTitle}</h2>
          <dl className="space-y-1 break-words">
            <dt className="text-muted">{T.recipient}</dt><dd>{quote.plan.args.account}</dd>
            <dt className="text-muted">{T.coin}</dt>
            <dd>{quote.plan.coin ? T.named(quote.plan.coin.symbol, quote.plan.args.asset) : quote.plan.args.asset}</dd>
            {quote.plan.coin ? <><dt className="text-muted">{T.coinAmount}</dt>
              <dd>{exitCoinText(quote.plan.units, quote.plan.coin)}</dd><dd className="text-sm text-muted">{T.units(quote.plan.units)}</dd></>
              : <><dt className="text-muted">{T.amount}</dt><dd>{quote.plan.units}</dd></>}
            {quote.feeCoin ? <><dt className="text-muted">{T.coinFee}</dt><dd>{exitCoinText(quote.fee, quote.feeCoin)}</dd>
              <dd className="text-sm text-muted">{T.units(quote.fee)}</dd></>
              : <><dt className="text-muted">{T.fee}</dt><dd>{quote.fee}</dd></>}
          </dl>
          {!quote.plan.coin && <p className="text-sm">{T.unnamed}</p>}
          <p>{T.counts}</p><p>{T.leftOut}</p>
          <label className="block">{T.wallet}
            <select className={field} value={wallet} disabled={busy} onChange={e => setWallet(e.target.value)}>
              <option value="">{T.choose}</option>
              {wallets.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          {!wallets.length && <><p>{T.noWallet}</p><Button variant="secondary" onClick={() => setWallets(exitWallets())}>{T.refreshWallets}</Button></>}
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy || !wallet} onClick={sign}>{T.sign}</Button>
            <Button disabled={busy} variant="secondary" onClick={() => setQuote(undefined)}>{T.back}</Button>
          </div>
          {busy && <p role="status">{T.pending}</p>}
        </>}
        {issue && <p role="alert">{issue}</p>}
        {result && <>
          <p role="status">{result.state === "paid" ? paidCoin ? T.paidCoins(`${unitsText(result.units, paidCoin.decimals)} ${T.named(paidCoin.symbol, paidCoin.asset)}`, result.units) : T.paid(result.units) : result.state === "unknown" ? T.unknown : T.failed}</p>
          <dl className="break-all">
            <dt className="text-muted">{T.request}</dt><dd>{result.hash}</dd>
            {result.state === "paid" && <><dt className="text-muted">{T.block}</dt><dd>{result.block}</dd></>}
          </dl>
          <Button variant="secondary" onClick={checkAgain}>{T.again}</Button>
        </>}
      </Card>
      <nav className="flex flex-wrap gap-3">
        <HelpLink topic="recovery" />
        <Link to="/" className="text-sm text-text underline">{T.home}</Link>
      </nav>
    </div>
  </main>;
}
