// @vitest-environment node
import { expect, it } from "vitest";
import { depositNodeUrl } from "./depositNode";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
it("accepts explicit secure nodes with paths and queries", () => {
  expect(depositNodeUrl("  wss://NODE.test:443/archive?network=one  ")).toBe("wss://node.test/archive?network=one");
});
it.each(["", "node.test", "https://node.test", "ws://node.test", "javascript:alert(1)", "wss:node.test",
  "wss://user:pass@node.test", "wss://node.test/#fragment", "wss://node.test/#", "wss://node.test/with space", "wss://node.test/\npath",
  "wss://node.test\\other", "wss://node.test/" + "a".repeat(2048)])("rejects %s without echoing the endpoint", input => {
  expect(() => depositNodeUrl(input)).toThrow(T.nodeUrl);
});
