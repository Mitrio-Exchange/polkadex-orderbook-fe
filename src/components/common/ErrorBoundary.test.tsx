import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { SHELL } from "@/copy/shell";
import { ErrorBoundary } from "./ErrorBoundary";

/*
 * Ground truth: clicking "Pro" produced a BLACK PAGE. An uncaught render error
 * unmounts the whole React tree, so a fault in one panel took the header, the
 * nav and every other panel with it - leaving nothing on screen to act on and
 * nothing useful to report.
 */

const Boom = ({ message = "kaboom" }: { message?: string }) => {
  throw new Error(message);
};

// React logs caught errors to console.error. Silence it per-test so a passing
// run is readable - but only around the throw, so a genuine unexpected error
// elsewhere still shows.
const silenceReactErrorLog = () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  return () => spy.mockRestore();
};

describe("ErrorBoundary", () => {
  it("renders its children when nothing is wrong", () => {
    render(
      <ErrorBoundary label="Panel">
        <p>all good</p>
      </ErrorBoundary>
    );
    expect(screen.getByText("all good")).toBeInTheDocument();
  });

  it("CONTAINS a render failure instead of blanking the page", () => {
    const restore = silenceReactErrorLog();
    render(
      <div>
        <p>sibling survives</p>
        <ErrorBoundary label="The Pro terminal">
          <Boom />
        </ErrorBoundary>
      </div>
    );
    // The half that matters: everything outside the boundary is still there.
    expect(screen.getByText("sibling survives")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    restore();
  });

  it("SHOWS the error message rather than hiding it behind an apology", () => {
    const restore = silenceReactErrorLog();
    render(
      <ErrorBoundary label="The Pro terminal">
        <Boom message="Cannot read properties of undefined (reading 'baseAsset')" />
      </ErrorBoundary>
    );
    // This exact message is what would have identified the Pro crash in one
    // glance instead of a black page.
    expect(
      screen.getByText(/Cannot read properties of undefined/)
    ).toBeInTheDocument();
    restore();
  });

  it("names the failing area, so the user knows what still works", () => {
    const restore = silenceReactErrorLog();
    render(
      <ErrorBoundary label="The Pro terminal">
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByText(/The Pro terminal could not load/)).toBeInTheDocument();
    expect(screen.getByText(/rest of the app is still working/i)).toHaveTextContent("If this happens again, share the message below.");
    restore();
  });

  it("recovers when the underlying problem is gone", () => {
    const restore = silenceReactErrorLog();

    const Flaky = () => {
      const [broken, setBroken] = useState(true);
      return (
        <>
          <button onClick={() => setBroken(false)}>fix it</button>
          <ErrorBoundary label="Panel">{broken ? <Boom /> : <p>recovered</p>}</ErrorBoundary>
        </>
      );
    };

    render(<Flaky />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    restore();
    return (async () => {
      await userEvent.click(screen.getByText("fix it"));
      await userEvent.click(screen.getByRole("button", { name: SHELL.tryAgain }));
      expect(screen.getByText("recovered")).toBeInTheDocument();
    })();
  });
});
