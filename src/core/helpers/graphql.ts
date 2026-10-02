/**
 * Apollo Client setup for the Orderbook GraphQL backend.
 *
 * - HTTP link for queries and mutations
 * - graphql-ws link for subscriptions
 * - split() routes each operation to the right transport
 * - Authorization header injection
 * - Centralised error logging
 *
 * ("Rust GraphQL Backend" in the old header, and "AppSync" further down, both
 * predate the migration. There is one backend; it is the Orderbook GraphQL
 * server, reached via GRAPHQL_URL / GRAPHQL_WS_URL.)
 */

import {
  ApolloClient,
  InMemoryCache,
  HttpLink,
  split,
  ApolloLink,
  from,
  NormalizedCacheObject,
  type DefaultOptions,
} from "@apollo/client";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { getMainDefinition } from "@apollo/client/utilities";
import { createClient, type ClientOptions } from "graphql-ws";
import { onError, type ErrorLink } from "@apollo/client/link/error";

import { getGraphQLConfig, getAuthToken } from "../config/graphql";
import { describeGraphQLFailure } from "./graphqlError";
import { notifyStreamReconnected, retryDelayMs } from "./streamHealth";

/**
 * Create HTTP link for queries and mutations
 */
const createHttpLink = (token?: string): HttpLink => {
  const config = getGraphQLConfig();
  const authToken = getAuthToken(token);

  return new HttpLink({
    uri: config.httpEndpoint,
    headers: {
      Authorization: authToken,
    },
  });
};

/**
 * Create WebSocket link for subscriptions
 */
const createWsLink = (token?: string): GraphQLWsLink | null => {
  const config = getGraphQLConfig();

  // No endpoint means no subscriptions. This used to also require the
  // useNewBackend flag, which is gone - config now derives wsEndpoint from
  // GRAPHQL_URL when GRAPHQL_WS_URL is unset, so this is only null when
  // GRAPHQL_URL itself is missing.
  if (!config.wsEndpoint) {
    console.warn(
      "[GraphQL WS] No wsEndpoint resolved (GRAPHQL_URL unset?) - subscriptions disabled."
    );
    return null;
  }

  const authToken = getAuthToken(token);

  return new GraphQLWsLink(createClient(wsClientOptions(config.wsEndpoint, authToken)));
};

/**
 * The websocket client's options. Exported so the reconnect behaviour is tested
 * as configured, not as remembered - see streamHealth.ts for why it matters.
 */
export const wsClientOptions = (url: string, authToken: string): ClientOptions => ({
  url,
  connectionParams: {
    Authorization: authToken,
  },
  // NEVER give up. This was 5, which stranded every live stream after about
  // half a minute offline. The wait is capped, so unlimited attempts cost one
  // small connection try every 30 seconds at worst.
  retryAttempts: Infinity,
  retryWait: (retries) =>
    new Promise((resolve) => setTimeout(resolve, retryDelayMs(retries))),
  shouldRetry: () => true,
  on: {
    connected: (_socket, _payload, wasRetry) => {
      console.log("[GraphQL WS] Connected");
      // Subscriptions resume by themselves; the events sent while we were
      // away do not. Tell the snapshot holders to refetch.
      if (wasRetry) notifyStreamReconnected();
    },
    closed: () => console.log("[GraphQL WS] Closed"),
    error: (error) => console.error("[GraphQL WS] Error:", error),
  },
});

/**
 * Create error link for centralized error handling: exactly ONE console.error
 * per failure, with the operation name and the server's own reason inside it.
 *
 * APOLLO 4 SIGNATURE, AND TYPED. The handler receives `{ error, result,
 * operation }`. It used to destructure Apollo 3's `{ graphQLErrors,
 * networkError }` behind a `: any`, so both were always undefined and every
 * failure - a GraphQL error, a 500, a dropped connection - was reported as a
 * missing transport, with the real reason thrown away (UX learnings 8.5). The
 * parameter now carries Apollo's own type, so the next major that renames
 * these fields fails `tsc` instead of going quiet. The wording lives in
 * graphqlError.ts, where it is tested through a real client.
 */
export const createErrorLink = (): ApolloLink =>
  onError(({ error, operation }: ErrorLink.ErrorHandlerOptions) => {
    console.error(describeGraphQLFailure(error, operation.operationName));
  });

/**
 * Create split link that routes operations to appropriate transport
 */
const createSplitLink = (token?: string): ApolloLink => {
  const httpLink = createHttpLink(token);
  const wsLink = createWsLink(token);
  const errorLink = createErrorLink();

  // No WebSocket link means no wsEndpoint was resolvable. Queries and
  // mutations still work over HTTP; subscriptions will simply never fire.
  if (!wsLink) {
    return from([errorLink, httpLink]);
  }

  // Split based on operation type
  const splitLink = split(
    ({ query }) => {
      const definition = getMainDefinition(query);
      return (
        definition.kind === "OperationDefinition" &&
        definition.operation === "subscription"
      );
    },
    wsLink,
    httpLink
  );

  return from([errorLink, splitLink]);
};

/**
 * Create Apollo Client instance
 *
 * @param token - Optional authentication token (defaults to READ_ONLY_TOKEN)
 * @returns Configured Apollo Client instance
 */
export const createApolloClient = (token?: string) => {
  const link = createSplitLink(token);

  return new ApolloClient({
    link,
    cache: new InMemoryCache({
      // Cache configuration
      typePolicies: {
        Query: {
          fields: {
            // Add field policies here if needed
          },
        },
      },
    }),
    defaultOptions: {
      watchQuery: {
        fetchPolicy: "cache-and-network",
        errorPolicy: "all",
      },
      query: {
        fetchPolicy: "network-only",
        errorPolicy: "all",
      },
      mutate: {
        errorPolicy: "all",
      },
    } as unknown as DefaultOptions,
  });
};

/**
 * Cached clients, keyed by auth token.
 *
 * This was a single instance ignoring the token argument after the first call.
 * The Authorization header is baked into the links at construction time, so
 * whichever token arrived first won for the rest of the session: the app opens
 * with READ_ONLY_TOKEN for public market data, and every later
 * `getApolloClient(userToken)` silently got the read-only client back. User
 * queries and subscriptions then ran unauthenticated - returning empty rather
 * than erroring, which is the hardest kind of failure to notice.
 *
 * Keyed by token instead. In practice this holds at most two entries
 * (read-only and the signed-in user).
 */
const apolloClients = new Map<string, ReturnType<typeof createApolloClient>>();

/**
 * Get or create the Apollo Client for a given token.
 *
 * @param token - Optional authentication token (defaults to READ_ONLY_TOKEN)
 * @param forceNew - Rebuild this token's client even if one is cached
 */
export const getApolloClient = (token?: string, forceNew = false) => {
  // Resolve through getAuthToken so an explicit read-only token and an omitted
  // one share a cache entry rather than building two identical clients.
  const key = getAuthToken(token);

  if (forceNew || !apolloClients.has(key)) {
    apolloClients.set(key, createApolloClient(token));
  }
  return apolloClients.get(key)!;
};

/**
 * Drop all cached clients. Use on logout or token refresh.
 */
export const resetApolloClient = (): void => {
  apolloClients.forEach((client) => client.clearStore());
  apolloClients.clear();
};
