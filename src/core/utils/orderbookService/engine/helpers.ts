
import type { GqlEnvelope } from "./pageEnvelope";
import {
  Maybe,
  sendQuery as sendQueryNew,
  sendMutation as sendMutationNew,
} from "@orderbook/core/helpers";

import { Websocket_streamsSubscription } from "../../../API";

import { BookUpdateEvent } from "./types";
import { readGqlPage } from "./pageEnvelope";
import { PriceLevel, Order } from "./../types";

/**
 * Shape of a GraphQL response envelope.
 *
 * Previously `GraphQLResult<T>` from `@aws-amplify/api`. Declared locally now:
 * it is a two-field envelope from the spec, not something Amplify defines, and
 * importing it was the last reason `@aws-amplify/api` appeared in this package.
 */
// `T = any` because writeStrategy uses it bare, as `(error as GraphQLResult)`,
// purely to reach `.errors` on a rejection.
export type GraphQLResponse<T = any> = {
  data?: T;
  errors?: { message: string }[];
};

type Props = {
  query: string;
  variables?: Record<string, unknown>;
  token?: string;
};

/**
 * Send a query or mutation to the Orderbook GraphQL backend.
 *
 * This file carried `// @ts-nocheck` until 2026-08-07 - a blanket exemption on
 * the single most-called module in the data layer, since every read and every
 * write goes through `sendEngineQuery`. It hid exactly two errors, both
 * circular-inference `TS7022`s, which is the usual shape of these: the comment
 * was added to get past something small and then outlived the reason.
 *
 * Worth stating plainly because it defeated a verification: a planted type
 * error in this file was NOT caught by `tsc`, which is the whole argument for
 * proving a harness rather than trusting it.
 *
 * The operation type is sniffed from the document because callers pass raw
 * strings from the generated queries/mutations rather than telling us which is
 * which. Apollo needs them on different client methods.
 *
 * Renamed from `sendQueryToAppSync` on 2026-08-07. The old name deferred this
 * because it was "called from ~40 places" - which was true, and was also the
 * argument for doing it sooner rather than later. The vendoring rule that made
 * the rename impossible is gone (FORK.md), so the deferral went with it.
 * across the read and write strategies, and renaming it in the same commit
 * that swaps the transport would make any regression ambiguous between the two.
 * Rename once this is confirmed working against the backend.
 */
export async function sendEngineQuery<T = any>({
  query,
  variables,
  token,
}: Props): Promise<T> {
  const isMutation = /^mutation[\s({]/i.test(query.trim());

  if (isMutation) {
    return (await sendMutationNew({
      mutation: query,
      variables,
      token,
    })) as T;
  }
  return (await sendQueryNew({ query, variables, token })) as T;
}

export const fetchFullListFromEngine = async <T = any>(
  query: string,
  variables: Record<string, unknown>,
  key: string
): Promise<T[]> => {
  let fullResponse: unknown[] = [];
  // Explicit annotation, not decoration: `nextToken` is seeded with null and
  // then reassigned from a value whose type is being inferred inside the same
  // loop, so inference is circular and TS falls back to an implicit `any`
  // (TS7022). That was one of the two errors the file's @ts-nocheck was hiding.
  let nextToken: string | null = null;
  do {
    const res: GqlEnvelope<unknown> = await sendEngineQuery({
      query,
      variables: nextToken ? { ...variables, nextToken } : variables,
    });

    // readGqlPage guards the null-field case and raises the server's own error
    // message. It lives in its own import-free module so it can be unit tested
    // without dragging the Apollo transport into the test - see
    // pageEnvelope.test.ts for the cases this used to get wrong.
    const page = readGqlPage<unknown>(res, key);

    fullResponse = [...fullResponse, ...page.items];
    nextToken = (page.nextToken as string | null) ?? null;
  } while (nextToken);
  return fullResponse as T[];
};

export const fetchListFromEngine = async <T = any[]>(
  query: string,
  variables: Record<string, unknown>,
  key: string
): Promise<{ response: T; nextToken: Maybe<string> }> => {
  const res: GqlEnvelope<unknown> = await sendEngineQuery({
    query,
    variables,
  });

  // Was `res.data[key]?.items`, which returned `undefined` when the field was
  // null and let the caller render that as an empty list. That is rule 3 - a
  // failed read is never an empty state - and readGqlPage exists precisely to
  // raise the server's own error message instead. Three type errors here were
  // the compiler saying so, and the file's @ts-nocheck was covering its mouth.
  const page = readGqlPage<unknown>(res, key);

  return { response: page.items as T, nextToken: page.nextToken };
};

export const fetchBatchFromEngine = async <T = any[]>(
  query: string,
  variables: Record<string, any>,
  key: string,
  LIST_LIMIT: number
): Promise<{ response: any[]; nextToken: Maybe<string> }> => {
  let nextToken = variables.nextToken;
  let response: any[] = [];
  do {
    const { nextToken: newNextToken, response: newResponse } =
      await fetchListFromEngine(
        query,
        nextToken ? { ...variables, nextToken } : variables,
        key
      );
    response = [...response, ...(newResponse || [])];
    nextToken = newNextToken;
  } while (response.length < LIST_LIMIT && nextToken);
  return { response, nextToken };
};

export const convertBookUpdatesToPriceLevels = (
  data: BookUpdateEvent
): PriceLevel[] => {
  const { b, a } = data;
  const bids = Object.entries(b).map(([p, q]): PriceLevel => ({
    side: "Bid",
    price: Number(p),
    qty: Number(q),
    seqNum: data.i,
  }));
  const asks = Object.entries(a).map(([p, q]): PriceLevel => ({
    side: "Ask",
    price: Number(p),
    qty: Number(q),
    seqNum: data.i,
  }));
  return [...bids, ...asks];
};

export function filterUserSubscriptionType(
  data: GraphQLResponse<Websocket_streamsSubscription>,
  type: string
) {
  return Boolean(
    data?.data?.websocket_streams?.data &&
    JSON.parse(data?.data.websocket_streams.data).type === type
  );
}

export const replaceOrPushOrder = (
  orders: Order[],
  newOrder: Order
): Order[] => {
  const index = orders.findIndex((order) => order.orderId === newOrder.orderId);
  if (index === -1) {
    return [...orders, newOrder];
  }
  return [...orders.slice(0, index), newOrder, ...orders.slice(index + 1)];
};

// Converts a GraphQL numeric-string field to a number, preserving null/undefined
// instead of coercing them to 0 - a genuinely missing value (no trades in the
// ticker window) must stay distinguishable from a real value of zero.
export const toNullableNumber = (
  value: string | number | null | undefined
): number | null =>
  value === null || value === undefined ? null : Number(value);

export const removeOrderFromList = (
  orders: Order[],
  newOrder: Order
): Order[] => {
  const index = orders.findIndex((order) => order.orderId === newOrder.orderId);
  if (index === -1) {
    return orders;
  }
  return [...orders.slice(0, index), ...orders.slice(index + 1)];
};
