
import type { GqlEnvelope } from "./pageEnvelope";
import {
  Maybe,
  sendQuery as sendQueryNew,
  sendMutation as sendMutationNew,
} from "@orderbook/core/helpers";

import { readGqlPage } from "./pageEnvelope";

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
