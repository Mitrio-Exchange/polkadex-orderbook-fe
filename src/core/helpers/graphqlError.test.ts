import { describe, it, expect, vi, afterEach } from "vitest";
import { ApolloClient, HttpLink, InMemoryCache, from, gql } from "@apollo/client";

import { createErrorLink } from "./graphql";

/*
 * END TO END: a real ApolloClient, the real error link, a real HttpLink - and
 * only the network faked, with real `Response` objects.
 *
 * UX learnings 8.5 is the reason for that shape. OFE's failure classifier had
 * passing tests the whole time it was misreporting every failure, because the
 * tests fed it hand-built facts and nothing tested the link that was supposed
 * to produce them. A unit test of describeGraphQLFailure alone would pass
 * against the broken link too. These go through Apollo, so they fail if the
 * link reads the wrong fields.
 */

const QUERY = gql`
  query FindUserByMainAccount($main: String!) {
    findUserByMainAccount(main_account: $main) {
      items {
        proxy
      }
    }
  }
`;

const run = async (fetchImpl: typeof fetch): Promise<string[]> => {
  const lines: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  });
  const client = new ApolloClient({
    link: from([createErrorLink(), new HttpLink({ uri: "http://graphql.test/", fetch: fetchImpl })]),
    cache: new InMemoryCache(),
  });
  await client.query({ query: QUERY, variables: { main: "5Grw" } }).catch(() => undefined);
  return lines.filter((l) => l.startsWith("[GraphQL]"));
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => vi.restoreAllMocks());

describe("the error link reports what the server actually said", () => {
  it("a 200 carrying a GraphQL error: the server's message, not 'no transport'", async () => {
    /*
      THE CASE THAT WAS INVISIBLE. OFE's link turned exactly this reply into
      "returned HTTP 200 with no data and no errors", 156 times. Ours turned it
      into "check the endpoint URL, CORS, and that a transport exists".
    */
    const lines = await run(async () =>
      json({ data: null, errors: [{ message: "account not found", path: ["findUserByMainAccount"] }] })
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("FindUserByMainAccount");
    expect(lines[0]).toContain("account not found");
    expect(lines[0]).toContain("path: findUserByMainAccount");
    expect(lines[0]).not.toMatch(/transport|no graphQLErrors/);
  });

  it("a 500: the status and the server's body", async () => {
    const lines = await run(
      async () => new Response("upstream engine timed out", { status: 500, headers: { "content-type": "text/plain" } })
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("HTTP 500");
    expect(lines[0]).toContain("upstream engine timed out");
  });

  it("no reply at all: says so, and keeps the browser's reason", async () => {
    const lines = await run(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/before any reply/);
    expect(lines[0]).toContain("Failed to fetch");
  });

  it("a successful query logs nothing", async () => {
    const lines = await run(async () => json({ data: { findUserByMainAccount: { items: [] } } }));
    expect(lines).toEqual([]);
  });
});
