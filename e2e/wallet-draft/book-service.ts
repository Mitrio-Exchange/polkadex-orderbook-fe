// Only the wallet-draft build and the explicit price fixture replace this read.
// Keep the app's real query, cache, amount validation and recovery controls.
import { venueService as live } from "../../src/core/utils/orderbookService/venue/service";

export function venueService() {
  const fixture = new URLSearchParams(location.search).get("bookFixture");
  if (fixture !== "1" && fixture !== "depth") return live();
  return {
    async book(market: string, depth?: 20 | 200, signal?: AbortSignal) {
      // Leave the ordinary query and its catalogue retries running while
      // the test controls just the grouped snapshot.
      if (fixture === "depth" && depth !== 200) return live().book(market, depth, signal);
      const response = await fetch(fixture === "depth" ? "/fixture-grouped-book" : "/fixture-simple-book", { signal });
      if (!response.ok) throw new Error("Fixture book unavailable");
      return response.json();
    },
  };
}
