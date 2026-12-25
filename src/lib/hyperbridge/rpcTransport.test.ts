import * as transportModule from "./rpcTransport";
import { parseRpcUrls, rpcTransport, saidNo } from "./rpcTransport";

/*
 * A dead RPC provider took the whole bridge down (drpc: "chain is not available
 * on free plan"). These cover the parsing that lets one env value carry several
 * endpoints so that cannot happen again.
 */
describe("parseRpcUrls", () => {
  it("reads a single URL", () => {
    expect(parseRpcUrls("https://a.example")).toEqual(["https://a.example"]);
  });

  it("splits a comma-separated list and trims whitespace", () => {
    expect(
      parseRpcUrls("https://a.example, https://b.example ,https://c")
    ).toEqual(["https://a.example", "https://b.example", "https://c"]);
  });

  it("returns empty for unset/blank so the caller can use the chain default", () => {
    expect(parseRpcUrls(undefined)).toEqual([]);
    expect(parseRpcUrls("")).toEqual([]);
    expect(parseRpcUrls("   ")).toEqual([]);
    // A trailing comma is the likeliest hand-editing slip in an env file.
    expect(parseRpcUrls("https://a.example,")).toEqual(["https://a.example"]);
    expect(parseRpcUrls(",,")).toEqual([]);
  });

  it("preserves order - the first URL is the primary", () => {
    const urls = parseRpcUrls("https://primary,https://backup");
    expect(urls[0]).toBe("https://primary");
  });
});

it("leaves the words for a failed transfer to the bridge deck", () => {
  // Its own three sentences had no screen: the transfer page reads BRIDGE (src/copy/bridge.ts).
  expect(transportModule).not.toHaveProperty("describeRpcError");
});

/* The answers below are what the test network's public endpoints gave on 2026-12-24. */
describe("a list of endpoints", () => {
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const error = (code: number, message: string) => reply({ jsonrpc: "2.0", id: 1, error: { code, message } });
  const ask = async (first: () => Response, second = () => reply({ jsonrpc: "2.0", id: 1, result: "0x2a" })) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (input: unknown) => {
      const url = String(input instanceof Request ? input.url : input);
      asked.push(new URL(url).host);
      return url.includes("first") ? first() : second();
    });
    const { request } = rpcTransport("https://first.example,https://second.example")({});
    const result = await request({ method: "eth_call", params: [] }).then((value) => ({ value }), (cause: unknown) => ({ cause }));
    vi.unstubAllGlobals();
    return { asked, ...result } as { asked: string[]; value?: unknown; cause?: unknown };
  };

  it.each([["a page that is gone", () => new Response("Not Found", { status: 404 })], ["a plan that ran out", () => error(-32001, "You've reached the usage limit")],
    ["a chain it does not serve", () => reply({ message: "chain is not available on free plan" }, 400)],
    ["a plan without money", () => reply({ error: { code: -32000, message: "insufficient funds for this plan" } }, 402)],
    ["an account without money", () => error(-32001, "account out of funds")], ["a daily limit", () => error(-32003, "daily request count exceeded")]])("asks the next one after %s", async (_name, first) => {
    const { asked, value } = await ask(first);
    expect(asked).toEqual(["first.example", "second.example"]);
    expect(value).toBe("0x2a");
  });
  it.each([["a contract that refuses", 3, "execution reverted"], ["an older node's words for it", -32000, "execution reverted: paused"],
    ["a wallet with too little", -32003, "EVM error: OutOfFunds"], ["other words for that", -32000, "insufficient funds for transfer"], ["a third node's words for a refusal", -32015, "VM execution error."]])(
    "takes %s as the answer, and does not hide it behind a dead endpoint", async (_name, code, message) => {
      const { asked, cause } = await ask(() => error(code, message), () => new Response("Not Found", { status: 404 }));
      expect(asked).toEqual(["first.example"]);
      expect(saidNo(cause)).toBe(true);
    });
  it("tries each endpoint once more when it is busy, and no more than that", async () => {
    const { asked } = await ask(() => new Response("", { status: 500 }), () => new Response("", { status: 500 }));
    expect(asked).toEqual(["first.example", "first.example", "second.example", "second.example"]);
  });
  it("gives the last endpoint's failure when none answers, which is not a no", async () => {
    const { cause } = await ask(() => new Response("", { status: 404 }), () => new Response("", { status: 404 }));
    expect(cause).toBeInstanceOf(Error);
    expect(saidNo(cause)).toBe(false);
  });
});

it("reads a no through every layer the client adds, and nothing else as one", () => {
  const loop: { cause?: unknown } = {};
  loop.cause = loop;
  // The client names some failures by their words. A page that failed is still no answer.
  const page = { name: "InsufficientFundsError", cause: { name: "HttpRequestError" } };
  for (const cause of [new Error("rpc down"), { code: 4001 }, undefined, "execution reverted", loop, page]) expect(saidNo(cause)).toBe(false);
  expect(saidNo({ cause: { cause: { code: 3 } } })).toBe(true);
});
