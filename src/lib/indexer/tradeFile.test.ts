// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { hexToU8a } from "@polkadot/util";
import vector from "@/venue/fixtures/outcomes-vectors.json";
import { readTradeFile } from "./tradeFile";

const base = "https://archive.example/venue/";
const anchor = { snapshotId: "47", blockNumber: "300", archiveUrl: base, outcomesRoot: vector.outcomes_root,
  status: "accepted" as const, governance: false, finalizedHash: "0x" + "cc".repeat(32), finalizedHeight: "420" };
const bytes = hexToU8a(vector.outcomes_scale);
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("checks every byte of the published snapshot path without sending credentials or following redirects", async () => {
  const get = vi.fn().mockResolvedValue(new Response(bytes));
  vi.stubGlobal("fetch", get);
  expect((await readTradeFile(anchor, new AbortController().signal)).records).toHaveLength(vector.records.length);
  expect(get).toHaveBeenCalledWith("https://archive.example/venue/snapshots/47/outcomes.scale", expect.objectContaining({
    credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: expect.anything(),
  }));
});

it.each(["", "/var/archive", "ftp://archive.example", "https://a:b@archive.example", "https://archive.example/?key=abc"])
("rejects an unusable archive address before reading it (%s)", async archiveUrl => {
  const get = vi.fn(); vi.stubGlobal("fetch", get);
  await expect(readTradeFile({ ...anchor, archiveUrl }, new AbortController().signal)).rejects.toThrow();
  expect(get).not.toHaveBeenCalled();
});

it.each(["http", "truncated", "root", "size", "streamed size"])("rejects a failed or incompatible file (%s)", async problem => {
  let reply = new Response(bytes);
  if (problem === "http") reply = new Response(bytes, { status: 404 });
  if (problem === "truncated") reply = new Response(bytes.subarray(0, bytes.length - 1));
  if (problem === "size") reply = new Response(bytes, { headers: { "content-length": String(9 * 1024 * 1024) } });
  if (problem === "streamed size") reply = new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(8 * 1024 * 1024)); controller.enqueue(bytes); controller.close(); },
  }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply));
  await expect(readTradeFile({ ...anchor, outcomesRoot: problem === "root" ? anchor.finalizedHash : anchor.outcomesRoot },
    new AbortController().signal)).rejects.toThrow(problem.includes("size") ? /large|limit/i : undefined);
});

it("aborts a stalled archive request at the read deadline", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn((_url, { signal }) => new Promise((_ok, fail) =>
    signal.addEventListener("abort", () => fail(signal.reason), { once: true }))));
  const rejection = expect(readTradeFile(anchor, new AbortController().signal)).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(15_001);
  await rejection;
});

it.each(["header", "stream"])("cancels a pending body immediately on the %s byte limit", async kind => {
  const cancel = vi.fn();
  const stream = new ReadableStream({
    start(controller) { if (kind === "stream") controller.enqueue(new Uint8Array(8 * 1024 * 1024 + 1)); },
    cancel,
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(stream, {
    headers: kind === "header" ? { "content-length": "8388609" } : {},
  })));
  await expect(readTradeFile(anchor, new AbortController().signal)).rejects.toThrow(/large|limit/i);
  expect(cancel).toHaveBeenCalledTimes(1);
});
