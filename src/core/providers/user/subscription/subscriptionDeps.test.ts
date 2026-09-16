// @vitest-environment node
//
// THIS FILE READS ITS OWN SOURCE TREE, so it needs node, not jsdom. The suite
// default is jsdom (vitest.config.ts), where the node builtins are shimmed and
// `readFileSync` is not a function - the file failed to LOAD, which vitest
// reports as a failed suite with zero tests rather than as a failing assertion.
//
// Worth noting how that got through: I verified this guard by executing its
// logic in a standalone node script and watching it catch the reintroduced bug.
// That proved the LOGIC and said nothing about whether vitest could load the
// file. Executing a module is not running its tests - the same lesson as
// learnings 10.5, one level up.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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
 * it is why the environment problem above went unnoticed: proving what a guard
 * decides says nothing about whether the runner can load it.
 */

// `__dirname` does not exist in an ES module, which would have been the NEXT
// failure after the environment one. Resolved relative to this file's own URL.
const SOURCE = readFileSync(
  fileURLToPath(new URL("./provider.tsx", import.meta.url)),
  "utf8"
);

/** The handlers passed to subscriber.subscribe* calls in this provider. */
const HANDLERS = [
  "onRecentTradeUpdates",
  "onOrderbookUpdates",
  "onOrderUpdates",
  "onUserTradeUpdate",
  "onTransactionsUpdate",
  "onTickerUpdates",
  "onBalanceUpdate",
  "onAccountsUpdate",
] as const;

/** Every `}, [ ... ]);` dependency array in the file. */
const depsArrays = (): string[] =>
  Array.from(SOURCE.matchAll(/\}, \[([^\]]*)\]\);/g)).map((m) => m[1]);

describe("subscription effects", () => {
  it("has dependency arrays to check, so this test cannot pass vacuously", () => {
    // If the file is restructured and the regex stops matching, every assertion
    // below would trivially pass over an empty list. Prove the probe first.
    expect(depsArrays().length).toBeGreaterThanOrEqual(8);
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
});
