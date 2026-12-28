import { expect, it } from "vitest";
import { sortOrdersDescendingTime } from "./sortOrderDescendingTime";

it("puts the newest first and a record without a date last, whatever the order was", () => {
  const [a, b, none] = [2, 1, NaN].map(time => ({ timestamp: new Date(time) }));
  for (const rows of [[a, b, none], [a, none, b], [b, a, none], [b, none, a], [none, a, b], [none, b, a]]) {
    expect(sortOrdersDescendingTime(rows)).toEqual([a, b, none]);
  }
});
