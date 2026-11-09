// @vitest-environment node
import { describe, expect, it } from "vitest";
import { removalNodeUrl } from "./removalNode";

describe("user-chosen removal status node", () => {
  it("accepts a secure independent node and trims pasted spaces", () => {
    expect(removalNodeUrl("  wss://NODE.test:443/chain  ")).toBe("wss://node.test/chain");
    expect(removalNodeUrl("wss://node.test/path?network=one")).toBe("wss://node.test/path?network=one");
  });
  it.each(["", "node.test", "https://node.test", "ws://node.test", "javascript:alert(1)",
    "wss://user:pass@node.test", "wss://node.test/#key", "wss://node.test/#", "wss://node.test/with space", "wss://node.test/\npath",
    "wss://node.test/" + "a".repeat(2048), "wss://node.test\\other", "wss:node.test"])("refuses %s", (url) => {
    expect(() => removalNodeUrl(url)).toThrow();
  });
});
