import { describe, expect, it } from "vitest";
import { ipfsBuildProblems, isSharedGatewayPath, routeHref } from "./hosting";
import { buildRuntimeConfig } from "./envKeys";

const env = {
  VENUE_GATEWAY_URL: "https://venue.example",
  VENUE_RPC_URL: "wss://chain.example",
  SERVER_BASE_URL: "", FAUCET_URL: "", ENABLE_FAUCET: "false",
};

describe("static IPFS configuration", () => {
  it("accepts direct endpoints, with the gateway socket derived from HTTPS", () => {
    expect(ipfsBuildProblems(buildRuntimeConfig(env))).toEqual([]);
    expect(ipfsBuildProblems(buildRuntimeConfig({ ...env, VENUE_GATEWAY_WS_URL: "wss://streams.example" }))).toEqual([]);
  });
  it.each(["/", "/gateway", "//venue.example", "http://venue.example", "https://user:secret@venue.example", "https://venue.example?key=secret", "https://venue.example#fragment", "https://", "https://venue.example/ white"])("rejects a non-public or non-secure gateway: %s", (url) => {
    expect(ipfsBuildProblems(buildRuntimeConfig({ ...env, VENUE_GATEWAY_URL: url })).join(" ")).toContain("VENUE_GATEWAY_URL");
  });
  it.each(["VENUE_RPC_URL", "VENUE_GATEWAY_WS_URL"])("rejects relative and insecure sockets: %s", (key) => {
    for (const value of ["/socket", "ws://node.example", "https://node.example", "wss://node.example?token=secret"]) {
      expect(ipfsBuildProblems(buildRuntimeConfig({ ...env, [key]: value })).join(" ")).toContain(key);
    }
  });
  it.each(["SERVER_BASE_URL", "FAUCET_URL", "ENABLE_FAUCET"])("names a service that needs a server proxy: %s", (key) => {
    const problems = ipfsBuildProblems(buildRuntimeConfig({ ...env, [key]: key === "ENABLE_FAUCET" ? "true" : "https://private-service.example" }));
    expect(problems.join(" ")).toContain(key);
    expect(problems.join(" ")).not.toContain("private-service.example");
  });
  it("accepts no indexer, and an absolute https indexer", () => {
    expect(ipfsBuildProblems(buildRuntimeConfig({ ...env, INDEXER_URL: "" }))).toEqual([]);
    expect(ipfsBuildProblems(buildRuntimeConfig({ ...env, INDEXER_URL: "https://indexer.example/graphql" }))).toEqual([]);
  });
  it.each(["/indexer", "http://indexer.example", "https://user:secret@indexer.example", "https://indexer.example?key=secret"])("rejects an indexer a static build cannot reach safely: %s", (url) => {
    const problems = ipfsBuildProblems(buildRuntimeConfig({ ...env, INDEXER_URL: url })).join(" ");
    expect(problems).toContain("INDEXER_URL");
    expect(problems).not.toContain("secret");
  });
  it("validates the effective alias value rather than a shadowed bare setting", () => {
    expect(ipfsBuildProblems(buildRuntimeConfig({ ...env, VITE_VENUE_GATEWAY_URL: "/" })).join(" ")).toContain("VENUE_GATEWAY_URL");
  });
});

describe("origin and links", () => {
  it.each(["/ipfs/bafyexample/", "/ipns/site.example/", "/ipfs/bafyexample/index.html", "/ipfs", "/ipns/", "/%69pfs/bafyexample/", "/ipfs%2Fbafyexample/", "//ipns/site.example/"])("blocks wallet use on shared path %s", (path) => {
    expect(isSharedGatewayPath(path)).toBe(true);
  });
  it.each(["/", "/index.html", "/app/", "/ipfs-guide/"])("allows a dedicated origin path %s", (path) => {
    expect(isSharedGatewayPath(path)).toBe(false);
  });
  it("keeps legal and recovery links on the same static document", () => {
    expect(routeHref("/privacy", "ipfs")).toBe("#/privacy");
    expect(routeHref("/wallet/activity?tab=orders&check=trade", "ipfs")).toBe("#/wallet/activity?tab=orders&check=trade");
    expect(routeHref("/privacy", "production")).toBe("/privacy");
  });
});
