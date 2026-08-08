import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Stops one broken panel from blanking the whole app.
 *
 * WHY THIS EXISTS
 * Clicking "Pro" produced a black page. An uncaught error in render unmounts
 * the entire React tree, so a fault in one panel takes the header, the nav and
 * every other panel with it - and leaves nothing on screen to say what
 * happened. That is the worst failure mode available: the user cannot act, and
 * cannot report anything useful either.
 *
 * A boundary converts that into a contained failure with a readable message. It
 * is the same principle as rule 3 - a failure must be visible as a failure, not
 * as an absence.
 *
 * The error text is SHOWN, not hidden behind "something went wrong". The person
 * seeing it is usually us or a tester, and the message is the whole value.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; label?: string; onReset?: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Console rather than a silent swallow: Sentry picks this up in a deployed
    // environment, and locally it is the only place the stack survives.
    console.error(
      `[${this.props.label ?? "app"}] render failed:`,
      error,
      info.componentStack
    );
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div role="alert" className="p-6 text-sm">
        <p className="font-semibold text-down">
          {this.props.label ? `${this.props.label} could not load.` : "This could not load."}
        </p>
        <p className="mt-2 text-muted max-w-prose">
          The rest of the app is still working. If this keeps happening, the
          message below is the useful part to report.
        </p>
        <pre className="mt-3 text-xs text-muted whitespace-pre-wrap break-words">
          {error.message || String(error)}
        </pre>
        <button
          type="button"
          className="mt-4 text-sm underline underline-offset-4 text-muted hover:text-text"
          onClick={() => {
            this.setState({ error: null });
            this.props.onReset?.();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
}
