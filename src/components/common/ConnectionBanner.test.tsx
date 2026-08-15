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

  it("answers the question a trader will actually have", () => {
    apiState = { connected: false, connecting: false };
    render(<ConnectionBanner />);

    const text = screen.getByRole("alert").textContent ?? "";
    // Their first thought is whether resting orders are at risk.
    expect(text).toContain("Existing orders are unaffected");
    // And whether to sit tight or reload.
    expect(text).toContain("still retrying");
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
