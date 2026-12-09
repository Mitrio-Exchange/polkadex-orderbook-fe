import { describe, expect, it } from "vitest";
import { APP_ENV_KEYS, buildRuntimeConfig } from "./envKeys";
import { resolveIndexerUrl } from "./indexer";

const { readFileSync } = globalThis.process.getBuiltinModule("node:fs");
const EXAMPLE = readFileSync(".env.example", "utf8");
const IPFS_EXAMPLE = readFileSync(".env.ipfs.example", "utf8");

describe("INDEXER_URL", () => {
  it("is declared, optional, and empty by default", () => {
    const key = APP_ENV_KEYS.find((k) => k.name === "INDEXER_URL");
    expect(key?.fallback).toBe("");
    expect(buildRuntimeConfig({}).INDEXER_URL).toBe("");
    expect(buildRuntimeConfig({ NEXT_PUBLIC_INDEXER_URL: "https://indexer.example" }).INDEXER_URL).toBe("https://indexer.example");
  });

  it.each([undefined, "", "   "])("empty means no indexer, not an error: %j", (raw) => {
    expect(resolveIndexerUrl(raw)).toEqual({ state: "none" });
  });

  it.each(["https://indexer.example/graphql", "http://127.0.0.1:3000", "/indexer/graphql", " https://indexer.example "])(
    "accepts %s",
    (raw) => {
      const setting = resolveIndexerUrl(raw);
      expect(setting.state).toBe("ready");
      expect(setting.state === "ready" && setting.url).toBe(raw.trim());
    }
  );

  it.each([
    "indexer.example",
    "ftp://indexer.example",
    "wss://indexer.example",
    "//indexer.example",
    "https://user:secret@indexer.example",
    "https://indexer.example?token=secret",
    "https://indexer.example#x",
    "https://indexer.example/a b",
    "https:/indexer.example",
    "/\\indexer.example/graphql",
    "/\\\\indexer.example",
    "/graphql?token=secret",
    "/graphql#x",
    "/a/../graphql",
  ])("refuses %s and does not echo it", (raw) => {
    const setting = resolveIndexerUrl(raw);
    expect(setting.state).toBe("invalid");
    expect(setting.state === "invalid" && setting.problem).toContain("INDEXER_URL");
    expect(JSON.stringify(setting)).not.toContain("secret");
  });

  it("is empty in both env examples", () => {
    for (const file of [EXAMPLE, IPFS_EXAMPLE]) {
      const lines = file.split("\n").filter((l) => l.startsWith("INDEXER_URL="));
      expect(lines).toEqual(["INDEXER_URL="]);
    }
  });
});
