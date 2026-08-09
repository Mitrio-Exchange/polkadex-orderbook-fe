import { Spinner } from "@/ui";
import { listStateMessage, resolveListState } from "@/lib/lists/listState";

/**
 * Renders the non-ready states of a list, so no screen has to decide again.
 *
 * The decision itself lives in `@/lib/lists/listState`, which is import-free
 * and tested. This component is deliberately thin: the moment the rule is
 * re-expressed inline in a screen, one of those copies will get the order of
 * the checks wrong and a failed read will render as "you have none".
 *
 * Usage:
 *
 *   const state = <ListState isLoading={...} isError={...} count={rows.length}
 *                            emptyText="No open orders" />;
 *   if (state) return state;      // loading, failed or empty
 *   return <Table>...</Table>;    // ready
 *
 * Returning `null` for "ready" is what makes that early-return read cleanly.
 */
export function ListState({
  isLoading,
  isError,
  count,
  emptyText,
  className,
  isConnected,
}: {
  isLoading: boolean;
  isError: boolean;
  count: number;
  emptyText: string;
  className?: string;
  /**
   * Pass `false` for lists that only exist once a wallet is attached.
   *
   * Omit it entirely for public lists (markets, order book, recent trades) -
   * those load for everyone and must not start asking people to connect.
   */
  isConnected?: boolean;
}) {
  const state = resolveListState({ isLoading, isError, count, isConnected });

  // Checked before the spinner, because the hooks that back these lists report
  // themselves as loading when they cannot fetch at all. Rendering a spinner
  // there promises data that is not on its way.
  if (state === "disconnected") {
    return (
      <div className={`${className ?? "text-center py-14 text-sm"} text-muted`}>
        {listStateMessage(state, emptyText)}
      </div>
    );
  }

  if (state === "ready") return null;

  if (state === "loading") {
    return (
      <div className={className ?? "flex justify-center py-14"}>
        <Spinner />
      </div>
    );
  }

  const message = listStateMessage(state, emptyText);

  // The caller's className sets LAYOUT; the state sets COLOUR, and it is
  // appended so a caller cannot accidentally style a failure as if it were a
  // neutral empty state. That distinction is the point of the component.
  const layout = className ?? "text-center py-14 text-sm";
  const tone = state === "failed" ? "text-down" : "text-muted";

  return (
    <div
      className={`${layout} ${tone}`}
      // Screen readers should hear a failed load as an alert; an empty list is
      // just information.
      role={state === "failed" ? "alert" : undefined}
    >
      {message}
    </div>
  );
}
