import { render, screen } from "@testing-library/react";

import { ListState } from "./ListState";

/*
 * The rule itself is tested in src/lib/lists/listState.test.ts. THIS file tests
 * the rendering contract, which the rule cannot: that a failure is announced to
 * assistive technology, that it is not styled as a neutral empty state, and
 * that a caller's className cannot override either.
 */

describe("ListState", () => {
  it("renders nothing when ready, so callers can early-return on it", () => {
    const { container } = render(
      <ListState isLoading={false} isError={false} count={3} emptyText="No orders" />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the caller's wording only when genuinely empty", () => {
    render(<ListState isLoading={false} isError={false} count={0} emptyText="No orders" />);
    expect(screen.getByText("No orders")).toBeInTheDocument();
  });

  it("NEVER shows the empty wording for a failure", () => {
    // The defect this whole mechanism exists to prevent: telling a user with two
    // resting orders that they have none.
    render(<ListState isLoading={false} isError count={0} emptyText="No open orders" />);
    expect(screen.queryByText("No open orders")).not.toBeInTheDocument();
    expect(screen.getByText(/could not load/i)).toBeInTheDocument();
  });

  it("announces a failure as an alert, and an empty list as plain information", () => {
    const { unmount } = render(
      <ListState isLoading={false} isError count={0} emptyText="No orders" />
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    unmount();

    render(<ListState isLoading={false} isError={false} count={0} emptyText="No orders" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the failure tone even when the caller passes a className", () => {
    // className sets LAYOUT; the state owns COLOUR. A caller must not be able to
    // style a failure as if it were a neutral empty state - that undoes the
    // distinction the component exists to make.
    const { container } = render(
      <ListState
        isLoading={false}
        isError
        count={0}
        emptyText="No orders"
        className="py-2"
      />
    );
    const el = container.firstElementChild as HTMLElement;
    expect(el.className).toContain("py-2");
    expect(el.className).toContain("text-down");
  });

  it("shows a spinner while loading, and no message", () => {
    render(<ListState isLoading isError={false} count={0} emptyText="No orders" />);
    expect(screen.queryByText("No orders")).not.toBeInTheDocument();
    expect(screen.queryByText(/could not load/i)).not.toBeInTheDocument();
  });
});

describe("ListState, disconnected", () => {
  /*
    A screenshot of /trading/PDEXUSDT showed the Open Orders panel spinning with
    no wallet connected. The logic test for `resolveListState` would not have
    caught it on its own - the defect was that nobody PASSED the flag. These
    assert the rendered result, which is where it was visible.
  */

  it("says what is needed instead of spinning forever", () => {
    render(
      <ListState
        isConnected={false}
        isLoading
        isError={false}
        count={0}
        emptyText="No open orders"
      />
    );

    expect(screen.getByText(/connect a wallet/i)).toBeTruthy();
    // The spinner is the actual bug. Its absence is the actual fix.
    expect(document.querySelector(".animate-spin")).toBeNull();
  });

  it("does not tell a disconnected user they have no orders", () => {
    render(
      <ListState
        isConnected={false}
        isLoading={false}
        isError={false}
        count={0}
        emptyText="No open orders"
      />
    );

    // "No open orders" is a claim about their account. We have not looked.
    expect(screen.queryByText("No open orders")).toBeNull();
  });

  it("is not an alert - needing a wallet is not a failure", () => {
    const { container } = render(
      <ListState
        isConnected={false}
        isLoading={false}
        isError={false}
        count={0}
        emptyText="No open orders"
      />
    );

    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("leaves public lists alone when the flag is omitted", () => {
    // Markets, the order book and recent trades load for everyone. If omitting
    // the flag started rendering a connect prompt, the front door would ask
    // every visitor for a wallet before showing them a single price.
    render(<ListState isLoading isError={false} count={0} emptyText="No markets" />);
    expect(screen.queryByText(/connect a wallet/i)).toBeNull();
    expect(document.querySelector(".animate-spin")).toBeTruthy();
  });

  it("still shows a connected user their loading and failed states", () => {
    const { rerender } = render(
      <ListState isConnected isLoading isError={false} count={0} emptyText="No open orders" />
    );
    expect(document.querySelector(".animate-spin")).toBeTruthy();

    rerender(
      <ListState isConnected isLoading={false} isError count={0} emptyText="No open orders" />
    );
    expect(screen.getByRole("alert").textContent).toContain("Could not load");
  });
});
