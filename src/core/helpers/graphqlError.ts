import {
  CombinedGraphQLErrors,
  CombinedProtocolErrors,
  ServerError,
  ServerParseError,
} from "@apollo/client/errors";

/**
 * One console line for one failed GraphQL operation, saying what actually
 * happened.
 *
 * WHY THIS EXISTS (UX learnings 8.5). The error link read Apollo 3's callback
 * fields - `graphQLErrors`, `networkError` - on Apollo 4, which passes
 * `{ error, result, operation }`. The parameter was typed `: any`, so both
 * names were always undefined and EVERY failure fell into the last branch:
 *
 *   "failed with no graphQLErrors and no networkError - check the endpoint
 *    URL, CORS, and that a transport exists"
 *
 * A server that answered "account not found", a 500, a dropped connection: all
 * reported as a configuration problem, with the server's own words discarded.
 * OFE turned the same silence into a month of Sentry events and a backend root
 * cause that was never true. Here it only reached the console, which is why
 * nobody noticed.
 *
 * Apollo 4 hands over ONE error, of one of a few classes, each with a static
 * `is()`. This distinguishes them and keeps what each one carries.
 */

/** Long enough to keep a server's explanation, short enough for one line. */
const BODY_LIMIT = 300;

const clip = (text: string | null | undefined): string => {
  const t = (text ?? "").trim().replace(/\s+/g, " ");
  return t.length > BODY_LIMIT ? `${t.slice(0, BODY_LIMIT)}...` : t;
};

const withPath = (message: string, path: unknown): string =>
  Array.isArray(path) && path.length ? `${message} (path: ${path.join(".")})` : message;

export const describeGraphQLFailure = (
  error: unknown,
  operationName: string | null | undefined
): string => {
  const op = operationName || "unknown operation";

  // The server answered, in GraphQL, and said what was wrong. Usually HTTP 200.
  if (CombinedGraphQLErrors.is(error)) {
    const reasons = error.errors.map((e) => withPath(e.message, e.path)).join("; ");
    return `[GraphQL] ${op} failed: ${reasons || error.message}`;
  }

  // A non-2xx reply. The body is where a GraphQL server explains a 400 or 500.
  if (ServerError.is(error)) {
    const body = clip(error.bodyText);
    return `[GraphQL] ${op} failed: HTTP ${error.statusCode}${body ? `: ${body}` : ""}`;
  }

  // A reply that was not JSON - often an HTML error page from a proxy.
  if (ServerParseError.is(error)) {
    const body = clip(error.bodyText);
    return `[GraphQL] ${op} failed: HTTP ${error.statusCode}, reply was not JSON${body ? `: ${body}` : ""}`;
  }

  // Subscription transport errors.
  if (CombinedProtocolErrors.is(error)) {
    const reasons = error.errors.map((e) => e.message).join("; ");
    return `[GraphQL] ${op} subscription failed: ${reasons || error.message}`;
  }

  // No response at all: DNS, CORS, offline, aborted. `fetch` rejects with a
  // TypeError whose message ("Failed to fetch", "Load failed") is browser-specific
  // but always present.
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return `[GraphQL] ${op} failed before any reply (network or CORS)${message ? `: ${message}` : ""}`;
};
