import { describe, it, expect } from "vitest";

// THE SOURCE, AS A STRING, VIA VITE - not via node's fs.
//
// `?raw` is a Vite feature and runs through the same transform pipeline as
// everything else, so this works in the suite's default jsdom environment with
// no node builtins involved at all.
//
// TWO FAILED ATTEMPTS GOT HERE, AND THE SHAPE OF THEM IS THE LESSON.
//   1. `readFileSync(join(__dirname, ...))` - jsdom shims the node builtins, so
//      `readFileSync is not a function` and the file failed to LOAD. vitest
//      reports that as a failed suite with zero tests, not a failing assertion.
//   2. `@vitest-environment node` plus `import.meta.url` - which fixed the
//      builtins and then hit vite-plugin-node-polyfills aliasing `node:url` to
//      node-stdlib-browser, whose proxy cannot be resolved as an ES module.
//
// Both attempts were me configuring my way around the bundler. `?raw` asks the
// bundler for the file instead, which is what it is for.
import SOURCE from "./provider.tsx?raw";

/*
 * A SOURCE-LEVEL TEST, BECAUSE THIS DEFECT LIVES IN THE SHAPE OF THE CODE.
 *
 * UX learnings 7.2a. Every websocket effect here used to list its handler in its
 * dependency array:
 *
 *     }, [tradeAddress, onOrderUpdates, isReady]);
 *
 * Those handlers close over the settings provider's toast callbacks, whose
 * context value is rebuilt on every render. So the handler identity changed on
 * every render, and the effect tore down and re-created the very channel that
 * had just delivered an update. THE ACT OF NOTIFYING THE USER DESTROYED THE
 * SUBSCRIPTION, and anything arriving in the gap was lost - which is why a fill
 * would only show up after switching tabs and back.
 *
 * There is nothing to assert about the OUTPUT. Every handler was correct, every
 * effect was correct, and the bug existed only in the relationship between eight
 * dependency arrays and the identities they named. Review passed it repeatedly.
 * OFE's guard for the same bug is source-level for the same reason, and there is
 * precedent in this repo: errorRecovery.test.ts asserts the ABSENCE of an export.
 *
 * The LOGIC was verified by reintroducing the bug and watching it be caught, per
 * learnings 10.5. That check ran in a standalone node script, not in vitest, and
 * is why two loading failures went unnoticed: proving what a guard DECIDES says
 * nothing about whether the runner can LOAD it.
 */

/** The handlers passed to the venue's watch.* streams in this provider. */
const HANDLERS = [
  "onRecentTradeUpdates",
  "onOrderbookUpdates",
  "onOrderUpdates",
  "onTickerUpdates",
  "onBalanceUpdate",
  "onStreamFailure",
] as const;

/** Every `}, [ ... ]);` dependency array in the file. */
const depsArrays = (): string[] =>
  Array.from(SOURCE.matchAll(/\}, \[([^\]]*)\]\);/g)).map((m) => m[1]);

describe("subscription effects", () => {
  it("has dependency arrays to check, so this test cannot pass vacuously", () => {
    // If the file is restructured and the regex stops matching, every assertion
    // below would trivially pass over an empty list. Prove the probe first: one
    // array per stream - trades, book, tickers, orders, balances.
    expect(depsArrays().length).toBeGreaterThanOrEqual(5);
  });

  it("never lists a message handler in a dependency array", () => {
    /*
      A subscription's lifetime depends on WHAT IT SUBSCRIBES TO - an address, a
      market, whether the transport is ready. Never on the function that handles
      its messages.
    */
    const offenders: string[] = [];
    for (const deps of depsArrays()) {
      for (const h of HANDLERS) {
        if (new RegExp(`\\b${h}\\b`).test(deps)) {
          offenders.push(`${h} in [${deps.trim()}]`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("reads every handler through a ref, which is what makes that safe", () => {
    // The converse assertion. Removing a handler from the deps array WITHOUT
    // reading it through a ref is worse than leaving it in: the effect stops
    // re-running and silently holds a stale closure, which looks correct and
    // drifts.
    const missing = HANDLERS.filter((h) => !SOURCE.includes(`${h}Ref.current`));
    expect(missing).toEqual([]);
  });

  it("declares a ref for every handler it reads through one", () => {
    const missing = HANDLERS.filter((h) => !SOURCE.includes(`const ${h}Ref = useRef(`));
    expect(missing).toEqual([]);
  });

  it("passes no bare handler as a subscribe callback", () => {
    /*
      The shape that started this: the handler handed straight to the subscriber
      on its own line. One call site had a different shape - an inline arrow,
      `(e) => onOrderUpdates(e, true)` - and it was the one the bulk edit missed,
      so it is named here explicitly rather than trusted to a pattern.
    */
    for (const h of HANDLERS) {
      const bareArgument = new RegExp(`\\n\\s+${h}\\s*\\n\\s*\\)`);
      expect(bareArgument.test(SOURCE)).toBe(false);
      const bareCall = new RegExp(`(?<!${h}Ref\\.current)(?<![A-Za-z])${h}\\(`);
      expect(bareCall.test(SOURCE)).toBe(false);
    }
  });

  it("refetches snapshots after a dropped connection", () => {
    // The hook is tested end to end in hooks/useRefetchOnReconnect.test.tsx;
    // this only proves the provider still calls it, which nothing else would.
    expect(SOURCE).toMatch(/^\s*useRefetchOnReconnect\(queryClient\);/m);
  });

  it("decides order notices outside the cache updater, from the payload", () => {
    /*
      The behaviour lives in orderUpdateNotice.ts and noticeDedupe.ts, tested
      there. This proves the provider still uses them, and that the three
      shapes they replaced have not come back: a notice pushed from inside the
      Open Orders updater, a fill gated on the cached row, and a STRING
      comparison of filled quantities ("10" > "9" is false).
    */
    expect(SOURCE).toContain("shouldAnnounceOrderState(noticeDedupe.current, payload)");
    expect(SOURCE).toContain("orderUpdateNotice(payload, previousOrder)");
    const start = SOURCE.indexOf("queryClient.setQueryData(openOrdersKey");
    expect(start).toBeGreaterThan(-1);
    const updater = SOURCE.slice(start, SOURCE.indexOf("});", start));
    expect(updater).not.toMatch(/onPushNotification|onHandleInfo/);
    expect(SOURCE).not.toMatch(/filledQuantity\s*>\s*\w+\.filledQuantity/);
    expect(SOURCE).not.toMatch(/findOrder\s*&&\s*payload\.status\s*===\s*"CLOSED"/);
  });
});

