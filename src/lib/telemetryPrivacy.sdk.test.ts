// @vitest-environment node
import { afterEach, expect, it } from "vitest";
import * as Sentry from "@sentry/react";
import { HIDDEN_NODE_LINK, privateBreadcrumb, privateTelemetryTransport } from "./telemetryPrivacy";

afterEach(async () => {
  await Sentry.close(2000);
  Sentry.getCurrentScope().clear();
  Sentry.getIsolationScope().clear();
});

it.each([false, true])("checks serialized SDK output with privacy guards = %s", async guarded => {
  const bodies: string[] = [];
  const link = "wss://archive.test/private-token?key=secret-value";
  const message = `disconnected from ${link}: 1006:: Abnormal Closure`;
  Sentry.init({
    dsn: "https://public@errors.invalid/1",
    defaultIntegrations: [], // No browser/network instrumentation in this Node test.
    ...(guarded ? { beforeBreadcrumb: privateBreadcrumb } : {}),
    tracesSampleRate: 1,
    enableLogs: true, enableMetrics: true,
    transport: options => {
      const transport = Sentry.createTransport(options, async request => {
        bodies.push(typeof request.body === "string" ? request.body : new TextDecoder().decode(request.body));
        return { statusCode: 200 };
      });
      return guarded ? privateTelemetryTransport(transport) : transport;
    },
  });
  Sentry.addBreadcrumb({ category: "console", message, data: { arguments: [message] } });
  Sentry.addBreadcrumb({ category: "ui.click", message: "check-transfer" });
  Sentry.captureException(new Error(message), { tags: { flow: "deposit-recovery" }, extra: { endpoint: link } });
  Sentry.captureMessage("Ordinary lookup error");
  // The SDK appends scope attributes to metrics AFTER beforeSendMetric.
  Sentry.setAttribute("node-from-scope", link);
  Sentry.startSpan({ name: "recovery-check", op: "test", forceTransaction: true }, () => {
    Sentry.startSpan({ name: message, op: "test.read", attributes: { endpoint: link } }, () => undefined);
  });
  Sentry.startSpan({ name: message, forceTransaction: true }, () => Sentry.captureMessage("error-with-trace"));
  Sentry.logger.error(message, { endpoint: link, flow: "deposit-recovery" });
  Sentry.metrics.count("recovery.check", 1, { attributes: { endpoint: link } });
  expect(await Sentry.flush(2000)).toBe(true);
  const output = bodies.join("\n");
  // Positive counterparts: actual events, spans, logs, metrics and UI context survive.
  for (const kind of ["event", "transaction", "log", "trace_metric"]) expect(output).toContain(`"type":"${kind}"`);
  for (const useful of ["Ordinary lookup error", "recovery-check", "deposit-recovery", "check-transfer"]) expect(output).toContain(useful);
  if (guarded) {
    for (const secret of ["archive.test", "private-token", "secret-value"]) expect(output).not.toContain(secret);
    expect(output).toContain(HIDDEN_NODE_LINK);
    expect(output).not.toContain('"category":"console"');
  } else {
    expect(output).toContain(link);
    expect(output).toContain('"category":"console"');
  }
});
