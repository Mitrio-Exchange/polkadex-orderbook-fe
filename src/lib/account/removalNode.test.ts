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

it("explains how to correct a rejected node link without repeating private details", () => {
  const invalid = "wss://private-user:secret@archive.test/#private-key";
  let message = "";
  try { removalNodeUrl(invalid); } catch (error) {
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
  expect(removalNodeUrl("wss://192.0.2.1")).toBe("wss://192.0.2.1/");
  const link = "wss://node.test/".padEnd(2048, "a");
  expect(removalNodeUrl(link)).toBe(link);
  expect(() => removalNodeUrl(link + "a")).toThrow(/2,?048 characters/i);
});
