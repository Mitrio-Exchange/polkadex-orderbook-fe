import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

let apiState: { connected?: boolean; connecting?: boolean } = {};

vi.mock("@orderbook/core/providers/public/nativeApi", () => ({
  useNativeApi: () => apiState,
}));

const { ConnectionBanner } = await import("./ConnectionBanner");

beforeEach(() => {
  apiState = { connected: true, connecting: false };
});

describe("ConnectionBanner", () => {
  it("says nothing while the connection is healthy", () => {
    const { container } = render(<ConnectionBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says nothing during a normal page load", () => {
    // Connecting is the first second of every visit. A banner here is one
    // people learn to ignore, and then it is absent on the load that matters.
    apiState = { connected: false, connecting: true };
    const { container } = render(<ConnectionBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("warns once the attempt has ended without success", () => {
    /*
      The state MM could not express at all. The provider dispatches
      NATIVEAPI_CONNECT_ERROR after the RPC bootstrap fails and leaves
      { connected: false, connecting: false }. Nothing read it, so a user found
      out by pressing Buy.
    */
    apiState = { connected: false, connecting: false };
    render(<ConnectionBanner />);

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("No connection");
  });

  it("uses the approved failure tint and edge for a lost connection", () => {
    apiState = { connected: false, connecting: false };
    render(<ConnectionBanner />);
    expect(screen.getByRole("alert")).toHaveClass("bg-failure/12", "border-b", "border-failure/45", "text-text");
  });

  it("explains the risk to waiting trades and where to check before retrying without a fallback", () => {
    vi.stubEnv("VITE_VENUE_FALLBACK_RPC_URL", "");
    apiState = { connected: false, connecting: false };
    const { rerender } = render(<ConnectionBanner />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/waiting trades.*(fill|go through|complete)/i);
    expect(alert).toHaveTextContent(/check.*History.*before.*try/i);
    expect(alert).not.toHaveTextContent(/unaffected|still retrying/i);
    expect(screen.queryByRole("button")).toBeNull();
    apiState = { connected: true };
    rerender(<ConnectionBanner />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps one complete warning while reading and removes it on recovery without moving draft focus", () => {
    vi.stubEnv("VITE_VENUE_FALLBACK_RPC_URL", "");
    apiState = { connected: false, connecting: false };
    const view = () => <><ConnectionBanner /><input aria-label="Draft amount" defaultValue="8" /></>;
    const { rerender } = render(view());
    const warning = screen.getByRole("alert");
    expect.soft(warning).toHaveAttribute("data-connection-warning");
    expect(warning).toHaveTextContent(/^No connection to the .* network\. Prices may be out of date\./);
    expect(warning).toHaveTextContent(/Waiting trades may still go through.*History.*Do not try again/i);
    expect(warning.textContent?.match(/No connection/g)).toHaveLength(1);
    warning.tabIndex = 0;
    warning.focus();
    warning.scrollTop = 50;
    rerender(view());
    expect(screen.getByRole("alert")).toBe(warning);
    expect(warning).toHaveFocus();
    expect(warning.scrollTop).toBe(50);
    const draft = screen.getByRole("textbox");
    draft.focus();
    apiState = { connected: true, connecting: false };
    rerender(view());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(draft).toHaveFocus();
    expect(draft).toHaveValue("8");
  });

  it("is an alert, not a status", () => {
    // `status` is polite and announces on idle; this stops the user doing what
    // they came to do, so it should interrupt.
    apiState = { connected: false, connecting: false };
    render(<ConnectionBanner />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

const snapshot = () => ({schema:1,genesisHash:__MM_RUNTIME_CONFIG__.VENUE_GENESIS_HASH,
  venueId:__MM_RUNTIME_CONFIG__.VENUE_ID, checkedAt:Date.now(),
  services:{site:"up",gateway:"down",rpc:"up",indexer:"up",rateLimits:"up",sponsor:"up"}});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("reads a scoped status source and announces an outage even when the local chain is up",async () => {
  vi.stubEnv("VITE_STATUS_FEED_URL","https://status.example.invalid/state.json");
  const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(snapshot())));
  vi.stubGlobal("fetch",request);
  render(<ConnectionBanner />);
  expect(await screen.findByRole("status")).toHaveTextContent(/Trading is down/);
  expect(request).toHaveBeenCalledWith("https://status.example.invalid/state.json", expect.objectContaining({credentials:"omit",redirect:"error",cache:"no-store"}));
});
it.each(["stale","wrong genesis","wrong venue","unknown value","malformed","offline"])("reports a missing status for %s",async reason => {
  vi.stubEnv("VITE_STATUS_FEED_URL","https://status.example.invalid/state.json");
  const state = snapshot();
  if (reason==="stale") state.checkedAt -= 310_000;
  if (reason==="wrong genesis") state.genesisHash="other";
  if (reason==="wrong venue") state.venueId="other";
  if (reason==="unknown value") state.services.rpc="bogus";
  vi.stubGlobal("fetch",async () => {
    if (reason==="offline") throw Error("fixture");
    return new Response(reason==="malformed"?"?":JSON.stringify(state));
  });
  render(<ConnectionBanner />);
  expect(await screen.findByRole("status")).toHaveTextContent(/We could not check the service/);
});

it("offers a fresh session after a disconnection only when an alternate RPC is configured",()=>{
  apiState={connected:false,connecting:false};
  vi.stubEnv("VITE_VENUE_FALLBACK_RPC_URL","wss://backup.invalid");
  render(<ConnectionBanner />);
  expect(screen.getByRole("button",{name:"Check both links again"})).toBeVisible();
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(/reloads the page/i);
  expect(alert.textContent?.match(/History/g)).toHaveLength(1);
  expect(alert).not.toHaveTextContent(/past trades/i);
});

it.each(["gateway", "rpc"])("points the %s outage to History before a repeat attempt", async service => {
  vi.stubEnv("VITE_STATUS_FEED_URL", "https://status.example.invalid/state.json");
  const state = snapshot();
  state.services.gateway = "up";
  if (service === "gateway") state.services.gateway = "down";
  else state.services.rpc = "down";
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(state)));
  render(<ConnectionBanner />);
  const status = await screen.findByRole("status");
  expect(status).toHaveTextContent(/check.*History.*before.*try/i);
});

it.each([true, false])("gives one safe next step for simultaneous outages with local connection %s", async connected => {
  apiState = { connected, connecting: false };
  vi.stubEnv("VITE_STATUS_FEED_URL", "https://status.example.invalid/state.json");
  const state = snapshot();
  state.services.rpc = "down";
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(state)));
  const { container, rerender } = render(<ConnectionBanner />);
  const status = await screen.findByRole("status");
  expect(status).toHaveTextContent(/Trading is down/);
  expect(status).toHaveTextContent(/link to the network is down/i);
  expect(container.textContent?.match(/History/g)).toHaveLength(1);
  expect(container).toHaveTextContent(/do not try again.*(unsure|not sure)/i);
  apiState = { connected: true };
  rerender(<ConnectionBanner />);
  expect(screen.getByRole("status")).toHaveTextContent(/History/);
  expect(screen.queryByRole("alert")).toBeNull();
});
