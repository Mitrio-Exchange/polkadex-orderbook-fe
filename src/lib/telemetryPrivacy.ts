import type { makeFetchTransport } from "@sentry/react";
type Transport = ReturnType<typeof makeFetchTransport>;
type Envelope = Parameters<Transport["send"]>[0];

export const HIDDEN_NODE_LINK = "[node link hidden]";
export const TELEMETRY_LIMITS = { depth: 16, nodes: 4000, string: 64 * 1024 } as const;

// Inspect common diagnostic encodings without decoding or retaining the actual
// payload. Replace the whole string, so a path/query token cannot survive next
// to a removed hostname. Heavily nested encodings fail closed as well.
function hasNodeLink(input: string): boolean {
  let text = input;
  for (let pass = 0; pass < 4; pass++) {
    if (/\bwss?\s*:/i.test(text)) return true;
    const decoded = text.replace(/\\\\/g, "\\")
      .replace(/\\u([0-9a-f]{4})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
      .replace(/%([0-9a-f]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
      .replace(/&(?:colon|#0*58|#x0*3a);/gi, ":");
    if (decoded === text) return false;
    text = decoded;
  }
  return true;
}

// Clone only bounded JSON-shaped telemetry. Never mutate an app Error/request,
// invoke a getter/toJSON, or pass through an uninspected subtree on failure.
export function sanitizeTelemetry<T extends object>(input: T): T | null {
  let nodes = 0;
  const ancestors = new Set<object>();
  const fail = (): never => { throw Error("Uninspectable telemetry"); };
  const visit = (value: unknown, depth: number): unknown => {
    if (++nodes > TELEMETRY_LIMITS.nodes || depth > TELEMETRY_LIMITS.depth) return fail();
    if (value === null || typeof value === "boolean") return value;
    if (typeof value === "string") {
      if (value.length > TELEMETRY_LIMITS.string) return fail();
      return hasNodeLink(value) ? HIDDEN_NODE_LINK : value;
    }
    if (typeof value === "number") return Number.isFinite(value) ? value : fail();
    if (typeof value !== "object" || ancestors.has(value)) return fail();
    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if (!array && prototype !== Object.prototype && prototype !== null) return fail();
    ancestors.add(value);
    try {
      const descriptors = Object.getOwnPropertyDescriptors(value);
      if (Object.keys(descriptors).length > TELEMETRY_LIMITS.nodes - nodes) return fail();
      if (array) {
        const length = descriptors.length.value as number;
        if (length > TELEMETRY_LIMITS.nodes - nodes) return fail();
        const output: unknown[] = [];
        for (let i = 0; i < length; i++) {
          const entry = descriptors[String(i)];
          if (entry && !("value" in entry)) return fail();
          output.push(entry?.value === undefined ? null : visit(entry.value, depth + 1));
        }
        return output;
      }
      const output = Object.create(null) as Record<string, unknown>;
      for (const [key, entry] of Object.entries(descriptors)) {
        if (!entry.enumerable) continue;
        if (key.length > TELEMETRY_LIMITS.string || !("value" in entry)) return fail();
        if (hasNodeLink(key) || entry.value === undefined) continue;
        output[key] = visit(entry.value, depth + 1);
      }
      return output;
    } finally { ancestors.delete(value); }
  };
  try { return visit(input, 0) as T; }
  catch { return null; }
}

export function privateBreadcrumb<T extends object>(input: T): T | null {
  const clean = sanitizeTelemetry(input);
  return (clean as { category?: unknown } | null)?.category === "console" ? null : clean;
}

export function privateReplayEvent<T extends object>(input: T): T | null {
  const clean = sanitizeTelemetry(input);
  const frame = clean as { data?: { tag?: unknown; payload?: { category?: unknown } } } | null;
  return frame?.data?.tag === "breadcrumb" && frame.data.payload?.category === "console" ? null : clean;
}

const JSON_ITEMS = new Set(["event", "transaction", "span", "log", "metric", "trace_metric", "session", "sessions", "client_report", "replay_event"]);

// Run AFTER SDK normalization/enrichment, including envelope trace headers.
// Replay recordings are already compressed here. Their custom diagnostics are
// filtered before buffering by privateReplayEvent; DOM/input masking remains
// mandatory. Do not use this wrapper without those replay protections.
export function privateTelemetryTransport(transport: Transport): Transport {
  return {
    flush: timeout => transport.flush(timeout),
    send: envelope => {
      const headers = sanitizeTelemetry(envelope[0]);
      if (!headers || envelope[1].length > TELEMETRY_LIMITS.nodes) return Promise.resolve({ statusCode: 200 });
      const items: [Record<string, unknown>, unknown][] = [];
      for (const [itemHeaders, payload] of envelope[1]) {
        const cleanHeaders = sanitizeTelemetry(itemHeaders);
        if (!cleanHeaders) continue;
        if (itemHeaders.type === "replay_recording") {
          if (typeof payload === "string" || payload instanceof Uint8Array) items.push([cleanHeaders, payload]);
        } else if (JSON_ITEMS.has(itemHeaders.type)) {
          const cleanPayload = sanitizeTelemetry(payload as object);
          if (cleanPayload) items.push([cleanHeaders, cleanPayload]);
        }
        // Unknown/binary attachments have no reviewed privacy policy. Drop them.
      }
      // The SDK models envelope variants as separate unions. The filter keeps
      // each accepted item's existing shape and changes only JSON values.
      return items.length ? transport.send([headers, items] as Envelope) : Promise.resolve({ statusCode: 200 });
    },
  };
}
