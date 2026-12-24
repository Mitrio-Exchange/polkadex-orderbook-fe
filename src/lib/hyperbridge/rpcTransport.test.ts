import * as rpcTransport from "./rpcTransport";
import { parseRpcUrls } from "./rpcTransport";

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
  expect(rpcTransport).not.toHaveProperty("describeRpcError");
});
