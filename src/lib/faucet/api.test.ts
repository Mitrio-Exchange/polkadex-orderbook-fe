// @vitest-environment node
import { FAUCET } from "@/copy/faucet";
import { describe, it, expect, vi, afterEach } from "vitest";

import { faucetEnabled, faucetDrip, faucetDripSepolia, faucetRegister } from "./api";

/*
 * What leaves the browser. The faucet key is the service's only protection, so
 * the browser must never send it - a server-side proxy does.
 */

afterEach(() => vi.restoreAllMocks());

const reply = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

describe("faucet client", () => {
  it("is enabled in this (testnet) build", () => {
    // If this fails, the tests below are testing the "not configured" path.
    expect(faucetEnabled()).toBe(true);
  });

  it("calls its own origin, with no credential header", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({ success: true, amount: "1" }));
    await faucetDrip("5Grw...", "PDEX");
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/faucet-api/api/drip");
    const headers = new Headers(init.headers);
    expect(headers.has("X-API-Key")).toBe(false);
    expect(JSON.parse(String(init.body))).toEqual({ address: "5Grw...", asset: "PDEX" });
  });

  it("names the missing proxy rather than blaming the faucet for bad JSON", async () => {
    // A host with no /faucet-api route serves index.html with a 200.
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true, status: 200,
      json: async () => { throw new SyntaxError("Unexpected token <"); },
    } as unknown as Response);
    await expect(faucetRegister("5Grw...")).rejects.toThrow(/could not be reached from this site/);
  });

  it("carries the service's own error text", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({ error: "Daily limit reached" }, 429));
    await expect(faucetDrip("5Grw...", "PDEX")).rejects.toThrow("Daily limit reached");
  });
});

it.each([{ success: false }, {}, { success: "true" }, null])("rejects an unconfirmed coin reply %j", async body => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(body));
  await expect(faucetDrip("5Grw...", "USDC")).rejects.toBeInstanceOf(Error);
});

it("preserves the rate limit status for user guidance even with an opaque response", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({}, 429));
  await expect(faucetDrip("5Grw...", "USDC")).rejects.toMatchObject({ status: 429 });
});

it("does not confirm a different coin or destination", async () => {
  const address = "0x" + "a".repeat(40);
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(reply({ success: true, asset: "USDT" }))
    .mockResolvedValueOnce(reply({ success: true, address: "0x" + "b".repeat(40), token: "USDC" }))
    .mockResolvedValueOnce(reply({ success: true, token: "USDT", address }));
  await expect(faucetDrip("5Grw...", "USDC")).rejects.toBeInstanceOf(Error);
  await expect(faucetDripSepolia(address, "USDC")).rejects.toBeInstanceOf(Error);
  await expect(faucetDripSepolia(address, "USDC")).rejects.toBeInstanceOf(Error);
});

it("accepts a matching Sepolia reply with checksum casing", async () => {
  const address = "0x" + "a".repeat(40);
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({
    success: true, address: "0x" + "A".repeat(40), token: "USDC", amount: "1",
  }));
  await expect(faucetDripSepolia(address, "USDC")).resolves.toMatchObject({ success: true });
});

it("rejects a different local recipient with wallet check guidance", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({ success: true, asset: "USDC", address: "different" }));
  await expect(faucetDrip("5Grw...", "USDC")).rejects.toThrow(FAUCET.unknown);
});

it("accepts a local recipient in another spelling of the same account", async () => {
  const address = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({ success: true, address, asset: "USDC" }));
  await expect(faucetDrip("5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", "USDC"))
    .resolves.toMatchObject({ address });
});

it.each([{ address: 17 }, { address: null }, { token: "USDT" }])("keeps contradictory Sepolia replies unknown %j", async fields => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({ success: true, ...fields }));
  await expect(faucetDripSepolia("0x" + "a".repeat(40), "USDC")).rejects.toThrow(FAUCET.unknown);
});

it("uses wallet check guidance for an unexpected local coin", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply({ success: true, asset: "USDT" }));
  await expect(faucetDrip("5Grw...", "USDC")).rejects.toThrow(FAUCET.unknown);
});
