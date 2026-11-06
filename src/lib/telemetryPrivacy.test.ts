import { describe, expect, it, vi } from "vitest";
import { HIDDEN_NODE_LINK, TELEMETRY_LIMITS, privateBreadcrumb, privateReplayEvent, privateTelemetryTransport, sanitizeTelemetry } from "./telemetryPrivacy";

const link = "wss://archive.test/private-token?key=secret-value";
// WsProvider.__internal__onSocketClose in the installed @polkadot/rpc-provider.
const providerError = `disconnected from ${link}: 1006:: Abnormal Closure`;
describe("node links at telemetry boundaries", () => {
  it("keeps useful ordinary diagnostics and never mutates the caller's data", () => {
    const event = { message: "Transfer lookup failed", level: "error", extra: { attempts: 2 }, tags: { flow: "deposit" } };
    const output = sanitizeTelemetry(event);
    expect(output).toEqual(event); expect(output).not.toBe(event); expect(output?.extra).not.toBe(event.extra);
  });
  it("redacts whole messages, nested URL values and keys without retaining token fragments", () => {
    const event = { exception: { values: [{ type: "Error", value: providerError }] },
      extra: { endpoint: link, [link]: "secret-value", ok: true }, breadcrumb: { data: { arguments: [providerError] } } };
    const output = sanitizeTelemetry(event);
    expect(output?.exception.values[0]).toEqual({ type: "Error", value: HIDDEN_NODE_LINK });
    expect(output?.extra.ok).toBe(true);
    const text = JSON.stringify(output);
    for (const secret of ["archive.test", "private-token", "secret-value"]) expect(text).not.toContain(secret);
    expect(event.extra.endpoint).toBe(link);
  });
  it.each([
    link, link.toUpperCase(), "ws://node.test/path?key=secret-value", encodeURIComponent(link), encodeURIComponent(encodeURIComponent(link)),
    JSON.stringify({ url: link }).replaceAll("/", "\\/"),
    "\\u0077\\u0073\\u0073\\u003a\\u002f\\u002farchive.test/private-token",
    "wss&#58;//archive.test/private-token",
  ])("hides raw and encoded node links: %s", text => {
    expect(sanitizeTelemetry({ message: text })?.message).toBe(HIDDEN_NODE_LINK);
  });
  it("drops console breadcrumbs, while retaining navigation and ordinary UI breadcrumbs", () => {
    expect(privateBreadcrumb({ category: "console", message: providerError, data: { arguments: [new Error(providerError)] } })).toBeNull();
    expect(privateBreadcrumb({ category: "navigation", data: { to: "/wallet/transfer" } })).toEqual({ category: "navigation", data: { to: "/wallet/transfer" } });
  });
  it("handles the actual replay console frame separately from DOM/input masking", () => {
    // ReplayConsoleFrame / ReplayBreadcrumbFrameEvent from the installed SDK.
    const frame = { type: 5, timestamp: 1000, data: { tag: "breadcrumb", payload: {
      timestamp: 1, type: "default", category: "console", level: "error", message: providerError,
      data: { logger: "console", arguments: [providerError] },
    } } };
    expect(privateReplayEvent(frame)).toBeNull();
    expect(privateReplayEvent({ ...frame, data: { tag: "breadcrumb", payload: {
      timestamp: 1, type: "default", category: "ui.click", message: "button", data: { nodeId: 9 },
    } } })).not.toBeNull();
    expect(JSON.stringify(privateReplayEvent({ ...frame, data: { tag: "performanceSpan", payload: { description: providerError } } }))).not.toContain("secret-value");
  });
  it("sanitizes span payloads while preserving trace IDs and timing", () => {
    const span = { span_id: "a".repeat(16), trace_id: "b".repeat(32), start_timestamp: 1, timestamp: 2,
      description: providerError, data: { "server.address": link } };
    expect(sanitizeTelemetry(span)).toEqual({ ...span, description: HIDDEN_NODE_LINK, data: { "server.address": HIDDEN_NODE_LINK } });
  });
});
describe("privacy hooks fail closed without invoking untrusted serialization", () => {
  it("does not invoke getters or toJSON hooks", () => {
    const getter = vi.fn(() => link); const toJSON = vi.fn(() => ({ endpoint: link }));
    expect(sanitizeTelemetry({ get endpoint() { return getter(); } })).toBeNull();
    expect(sanitizeTelemetry({ toJSON })).toBeNull();
    expect(getter).not.toHaveBeenCalled(); expect(toJSON).not.toHaveBeenCalled();
  });
  it("drops cycles, opaque objects, throwing proxies and payloads beyond the traversal budgets", () => {
    const cycle: Record<string, unknown> = {}; cycle.self = cycle;
    const deep: Record<string, unknown> = {}; let cursor = deep;
    for (let i = 0; i < TELEMETRY_LIMITS.depth + 2; i++) { cursor.next = {}; cursor = cursor.next as Record<string, unknown>; }
    cursor.url = link;
    for (const input of [cycle, deep, { raw: new Error(link) }, new Proxy({}, { ownKeys() { throw Error(link); } }),
      { text: "x".repeat(TELEMETRY_LIMITS.string + 1) }, { items: Array.from({ length: TELEMETRY_LIMITS.nodes + 1 }, () => link) }]) {
      expect(sanitizeTelemetry(input)).toBeNull();
    }
  });
  it("drops unsafe items and unreviewed attachments; forwards only inspectable reports", async () => {
    const send = vi.fn().mockResolvedValue({ statusCode: 200 }); const flush = vi.fn().mockResolvedValue(true);
    const transport = privateTelemetryTransport({ send, flush });
    await transport.send([{}, [[{ type: "event" }, { raw: new Error(link) }], [{ type: "attachment", filename: "raw" }, new Uint8Array([1])]]]);
    expect(send).not.toHaveBeenCalled();
    await transport.send([{ trace: { transaction: providerError } }, [[{ type: "event" }, { message: providerError }]]]);
    expect(send).toHaveBeenCalledOnce();
    expect(JSON.stringify(send.mock.calls)).toContain(HIDDEN_NODE_LINK);
    expect(JSON.stringify(send.mock.calls)).not.toContain("secret-value");
    await transport.flush(100); expect(flush).toHaveBeenCalledWith(100);
  });
  it("preserves already filtered and compressed replay recordings without attempting JSON conversion", async () => {
    const send = vi.fn().mockResolvedValue({ statusCode: 200 });
    const data = new Uint8Array([120, 156, 3, 0]);
    // Installed replay createReplayEnvelope: metadata item, then recording bytes.
    await privateTelemetryTransport({ send, flush: async () => true }).send([{}, [
      [{ type: "replay_event" }, { type: "replay_event", urls: [link] }],
      [{ type: "replay_recording", length: data.length }, data],
    ]]);
    expect(send.mock.calls[0][0][1][0][1].urls).toEqual([HIDDEN_NODE_LINK]);
    expect(send.mock.calls[0][0][1][1][1]).toBe(data);
  });
});
