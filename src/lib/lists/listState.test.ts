import { listStateMessage, resolveListState } from "./listState";

/*
 * Ground truth: OFE showed "No open orders" to a user who had two, because the
 * read had failed and `initialData: []` made failure indistinguishable from
 * emptiness. The assertions below are the ones that would have caught it.
 */

describe("resolveListState", () => {
  it("is loading while in flight, whatever else is true", () => {
    // Showing an error mid-refetch makes a working app look broken.
    expect(
      resolveListState({ isLoading: true, isError: true, count: 0 })
    ).toBe("loading");
    expect(
      resolveListState({ isLoading: true, isError: false, count: 5 })
    ).toBe("loading");
  });

  it("REPORTS FAILURE FOR A FAILED EMPTY LIST - the whole reason this exists", () => {
    // This is the exact shape of the OFE defect: a failed query, initialData
    // [], count 0. If this ever returns "empty", the bug is back.
    expect(
      resolveListState({ isLoading: false, isError: true, count: 0 })
    ).toBe("failed");
  });

  it("prefers failure over stale content too", () => {
    // A failed refetch that still holds previous data must not present that
    // data as current: the user cannot tell it is stale, and on an order book
    // stale means wrong.
    expect(
      resolveListState({ isLoading: false, isError: true, count: 3 })
    ).toBe("failed");
  });

  it("is empty only when the read SUCCEEDED and returned nothing", () => {
    expect(
      resolveListState({ isLoading: false, isError: false, count: 0 })
    ).toBe("empty");
  });

  it("is ready when there is something to show", () => {
    expect(
      resolveListState({ isLoading: false, isError: false, count: 1 })
    ).toBe("ready");
  });

  it("treats a nonsense count as empty rather than ready", () => {
    // `count` is usually `something?.length`; an upstream undefined yields NaN,
    // and NaN > 0 is false. Assert the intent rather than relying on that.
    expect(
      resolveListState({ isLoading: false, isError: false, count: NaN })
    ).toBe("empty");
    expect(
      resolveListState({ isLoading: false, isError: false, count: -1 })
    ).toBe("empty");
  });
});

describe("listStateMessage", () => {
  it("says it could not load, rather than claiming there is nothing", () => {
    const msg = listStateMessage("failed", "No open orders");
    expect(msg).toContain("Could not load");
    // The empty text must never be used for a failure - that is the defect
    // expressed as copy.
    expect(msg).not.toContain("No open orders");
  });

  it("uses the caller's wording when genuinely empty", () => {
    expect(listStateMessage("empty", "No open orders")).toBe("No open orders");
  });

  it("says nothing while loading or ready", () => {
    expect(listStateMessage("loading", "x")).toBeNull();
    expect(listStateMessage("ready", "x")).toBeNull();
  });
});
