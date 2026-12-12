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

it("explains how to correct a rejected node link without repeating private details", () => {
  const invalid = "wss://private-user:secret@archive.test/#private-key";
  let message = "";
  try { depositNodeUrl(invalid); } catch (error) {
    if (error instanceof Error) message = error.message;
  }
  expect(message).toContain("wss://");
  expect(message).toMatch(/without spaces/i);
  expect(message).toMatch(/name or (?:IP )?address/i);
  expect(message).toMatch(/user ?names?/i);
  expect(message).toMatch(/passwords?/i);
  expect(message).toContain("#");
  expect(message).toMatch(/2,?048 characters/i);
  expect(message).not.toMatch(/fragment|private-user|secret|archive\.test|private-key/i);
});

it("accepts the full link limit and explains how to fix longer links", () => {
  expect(depositNodeUrl("wss://192.0.2.1")).toBe("wss://192.0.2.1/");
  const link = "wss://node.test/".padEnd(2048, "a");
  expect(depositNodeUrl(link)).toBe(link);
  expect(() => depositNodeUrl(link + "a")).toThrow(/2,?048 characters/i);
});
