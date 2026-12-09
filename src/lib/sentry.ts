/**
 * Sentry for MM.
 *
 * MM has its own Sentry project, separate from OFE's (AD-13). A shared DSN
 * would merge two apps' issues into one stream and destroy attribution - when
 * something breaks you want to know WHICH app broke, and issue grouping is by
 * message and stack, both of which look similar across two apps that vendor the
 * same data layer.
 *
 * `@sentry/react`, not `@sentry/nextjs`: MM is a Vite SPA. The Next package
 * pulls in server and edge instrumentation that has nothing to run here.
 *
 * TWO THINGS CARRIED OVER FROM OFE, both learned the hard way:
 *
 * 1. THE IMPORT IS DYNAMIC. A static import is unconditional, so the whole SDK
 *    is bundled and parsed even in development and even when no DSN is set. In
 *    OFE that cost showed up as a blank first paint. Here it is loaded only
 *    when there is a DSN to send to.
 *
 * 2. NORMAL USER BEHAVIOUR IS NOT A DEFECT. A declined wallet signature throws
 *    a bare "Rejected", which sat in OFE's issue list with the same weight as a
 *    real crash and trained everyone to skim past the list. The patterns below
 *    are anchored so that an ENGINE rejection ("Order Rejected by the engine")
 *    is still reported while a user's is not.
 *
 * Sampling defaults are conservative on purpose. Traces and replays are metered
 * separately from errors, and a trading UI generates continuous activity; once
 * the quota is gone Sentry drops events including the errors you installed it
 * for. Errors are always captured at 100%.
 */

/**
 * Messages that describe a user's choice or a browser quirk, not a fault.
 *
 * Keep this list import-free and exported so it can be unit-tested without
 * loading the SDK - the same shape as OFE's `sentryNoise.ts`.
 */
export const IGNORED_ERRORS: (string | RegExp)[] = [
  // Anchored: a bare "Rejected" is a declined signature. "Order Rejected by
  // the engine" must still reach us.
  /^Rejected$/,
  "User rejected the request",
  "UserRejectedRequestError",
  "User denied transaction signature",
  // The extension was reloaded or disabled mid-session.
  "Extension context invalidated",
  // Benign browser noise, reported by every app that renders a resizing chart.
  /ResizeObserver loop/,
  // Wallet injection races: several extensions fight over window.ethereum.
  "Cannot redefine property: ethereum",
];

export const isIgnoredMessage = (message: string): boolean =>
  IGNORED_ERRORS.some((p) =>
    typeof p === "string" ? message.includes(p) : p.test(message)
  );

import { REPLAY_POLICY } from "./sentryReplayPolicy";
import { privateBreadcrumb, privateReplayEvent, privateTelemetryTransport } from "./telemetryPrivacy";

const env = import.meta.env as unknown as Record<string, string | undefined>;

const rate = (value: string | undefined, fallback: number): number => {
  // Empty means unset, not zero. `SENTRY_TRACES_SAMPLE_RATE=` in a file would
  // otherwise silently disable tracing, because Number("") is 0 and 0 is a
  // valid rate.
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : fallback;
};

const DSN = import.meta.env.VITE_SENTRY_DSN ?? "";
const mainnet = import.meta.env.VITE_NETWORK === "mainnet";

type ReportingTransport = ReturnType<typeof import("@sentry/react").makeFetchTransport>;
const safeKinds = new Set(["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "URIError"]);

// Mainnet only needs grouped error counts. Build the outgoing envelope from
// scratch after SDK enrichment. Wallet/provider messages, contexts, replay
// bytes, HTTP data and even incoming envelope headers stay local.
function mainnetTransport(transport: ReportingTransport): ReportingTransport {
  return {
    flush: timeout => transport.flush(timeout),
    send: async ([, items]) => {
      for (const [header, raw] of items) {
        if (header.type !== "event" || typeof raw !== "object" || !raw) continue;
        const event = raw as {event_id?: string; exception?: {values?: {type?: string}[]}};
        if (typeof event.event_id !== "string" || !/^[a-f0-9]{32}$/.test(event.event_id)) continue;
        const type = event.exception?.values?.[0]?.type;
        const kind = type && safeKinds.has(type) ? type : "Error";
        return transport.send([{event_id:event.event_id, sent_at:new Date().toISOString()}, [[{type:"event"}, {
          event_id:event.event_id, timestamp:Date.now()/1000, level:"error", platform:"javascript",
          environment:"mainnet", exception:{values:[{type:kind,value:kind}]},
        }]]]);
      }
      return {statusCode:200};
    },
  };
}

/**
 * Initialise error reporting. Safe to call unconditionally; it no-ops without
 * a DSN and never rejects, because failing to load error reporting must not
 * stop the app from booting.
 */
export const initSentry = (): void => {
  if (!DSN) return;

  void import("@sentry/react")
    .then((Sentry) => {
      Sentry.init({
        dsn: DSN,
        transport: options => (mainnet ? mainnetTransport : privateTelemetryTransport)(Sentry.makeFetchTransport(options)),
        beforeBreadcrumb: privateBreadcrumb,
        // Without this every event claims to be "production" and the
        // environment filter is useless - OFE's whole issue list looked like
        // prod for weeks.
        environment: mainnet ? "mainnet" : env.VITE_SENTRY_ENVIRONMENT || "development",
        ignoreErrors: IGNORED_ERRORS,

        // DATA COLLECTION - a decision, not a default.
        //
        // `dataCollection` replaced the deprecated `sendDefaultPii` in SDK
        // 10.54.0, and its defaults COLLECT: user identity fields are populated
        // automatically, and HTTP request and response bodies are captured.
        //
        // On this app those bodies are GraphQL traffic carrying balances, order
        // sizes and wallet addresses. A wallet address is a pseudonymous
        // financial identifier that links every trade a person has ever made,
        // and shipping that to a third party by default is not a call to make
        // silently on a non-custodial exchange. Both are therefore off.
        //
        // Turning either back on is a privacy-policy question before it is an
        // engineering one.
        dataCollection: {
          userInfo: false,
          httpBodies: [],
        },

        integrations: [
          // Provider console arguments may contain keyed node links. Neither
          // DOM masking nor input masking protects diagnostic breadcrumbs.
          Sentry.breadcrumbsIntegration({ console: false }),
          /*
            MASKING IS STATED, NOT INHERITED.

            This call used to pass `blockAllMedia: true` alone, beside a comment
            claiming replays were "left unmasked deliberately". All three flags
            were already the SDK's defaults, so the one we passed was a no-op and
            replays were fully masked the whole time - the comment described the
            opposite of what shipped.

            The values now come from `replayPolicy.ts`, which records why each
            one is what it is and is asserted by test against the SDK's defaults,
            so a version that flips one fails locally rather than on a user.
          */
          ...(mainnet ? [] : [Sentry.replayIntegration({ ...REPLAY_POLICY, networkCaptureBodies: false, beforeAddRecordingEvent: privateReplayEvent })]),
        ],
        tracesSampleRate: mainnet ? 0 : rate(env.VITE_SENTRY_TRACES_SAMPLE_RATE, 0.1),
        // Record no routine sessions, but keep 100% of sessions that hit an
        // error. A replay of a session where nothing went wrong is rarely
        // watched. Raising the session rate is a privacy-policy question, not
        // just a quota one - see replayPolicy.ts for what a replay does and does
        // not contain.
        replaysSessionSampleRate: mainnet ? 0 : rate(
          env.VITE_SENTRY_REPLAY_SESSION_SAMPLE_RATE,
          0
        ),
        replaysOnErrorSampleRate: mainnet ? 0 : 1.0,
      });
    })
    .catch(() => console.error("[sentry] failed to initialise; private details omitted"));
};
