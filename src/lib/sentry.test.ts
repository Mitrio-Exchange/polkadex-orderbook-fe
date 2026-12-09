import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { REPLAY_POLICY } from "./sentryReplayPolicy";
const mock = vi.hoisted(() => ({ loads: 0, init: vi.fn(), replay: vi.fn(), breadcrumbs: vi.fn(), send: vi.fn() }));
vi.mock("@sentry/react", () => {
  mock.loads++;
  return { init: mock.init, replayIntegration: mock.replay, breadcrumbsIntegration: mock.breadcrumbs,
    makeFetchTransport: () => ({ send: mock.send, flush: async () => true }) };
});
beforeEach(() => { vi.resetModules(); mock.init.mockReset(); mock.send.mockReset().mockResolvedValue({ statusCode: 200 }); mock.replay.mockReset().mockReturnValue({ name: "Replay" }); mock.breadcrumbs.mockReset().mockReturnValue({ name: "Breadcrumbs" }); });
afterEach(() => vi.unstubAllEnvs());
it("does not load or initialize reporting without a configured DSN", async () => {
  vi.stubEnv("VITE_SENTRY_DSN", ""); const before = mock.loads;
  await (await import("./sentry")).initSentry(); await vi.dynamicImportSettled();
  expect(mock.loads).toBe(before); expect(mock.init).not.toHaveBeenCalled();
});
it("installs guards for errors, breadcrumbs, traces, logs, metrics and replay diagnostics", async () => {
  vi.stubEnv("VITE_SENTRY_DSN", "https://public@errors.invalid/1");
  await (await import("./sentry")).initSentry(); await vi.dynamicImportSettled();
  expect(mock.init).toHaveBeenCalledOnce(); expect(mock.loads).toBeGreaterThan(0);
  const options = mock.init.mock.calls[0][0];
  const sensitive = { message: "disconnected from wss://node.test/private?key=secret" };
  expect(options.beforeBreadcrumb).toBeTypeOf("function");
  expect(JSON.stringify(options.beforeBreadcrumb(sensitive))).not.toContain("secret");
  await options.transport({}).send([{}, [[{ type: "event" }, sensitive]]]);
  expect(mock.send).toHaveBeenCalledOnce(); expect(JSON.stringify(mock.send.mock.calls)).not.toContain("secret");
  expect(mock.breadcrumbs).toHaveBeenCalledWith({ console: false });
  const replay = mock.replay.mock.calls[0][0];
  expect(replay).toMatchObject({ ...REPLAY_POLICY, networkCaptureBodies: false });
  expect(replay.beforeAddRecordingEvent).toBeTypeOf("function");
  expect(options.dataCollection).toEqual({ userInfo: false, httpBodies: [] });
});
it("contains an SDK startup failure without logging its raw error", async () => {
  vi.stubEnv("VITE_SENTRY_DSN", "https://public@errors.invalid/1");
  mock.init.mockImplementationOnce(() => { throw Error("wss://node.test/private?key=secret"); });
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await (await import("./sentry")).initSentry(); await vi.dynamicImportSettled();
  expect(log).toHaveBeenCalledOnce(); expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  expect(log.mock.calls[0]).toHaveLength(1);
});

it("mainnet sends only error counts with reviewed grouping and no arbitrary diagnostic text",async()=>{
  vi.stubEnv("VITE_NETWORK","mainnet");
  vi.stubEnv("VITE_SENTRY_DSN","https://public@errors.invalid/1");
  (await import("./sentry")).initSentry(); await vi.dynamicImportSettled();
  const options=mock.init.mock.calls[0][0];
  const secret="private-fixture-signer-data";
  const id="a".repeat(32);
  await options.transport({}).send([{event_id:id,trace:{data:secret}}, [
    [{type:"event",extra:secret},{event_id:id,exception:{values:[{type:"TypeError",value:secret}]},
      extra:{token:secret},request:{url:secret},breadcrumbs:[{message:secret}]}],
    [{type:"replay_recording"},secret], [{type:"transaction"},{transaction:secret}],
  ]]);
  expect(mock.send).toHaveBeenCalledOnce();
  const payload=mock.send.mock.calls[0][0];
  expect(JSON.stringify(payload)).not.toContain(secret);
  expect(payload[1]).toHaveLength(1);
  expect(payload[1][0][1]).toMatchObject({event_id:id,environment:"mainnet",exception:{values:[{type:"TypeError"}]}});
  expect(options.replaysOnErrorSampleRate).toBe(0);
  expect(options.tracesSampleRate).toBe(0);
});
