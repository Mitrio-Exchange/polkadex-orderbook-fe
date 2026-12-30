// Only the wallet-draft build and the explicit price fixture replace this read.
// Keep the app's real query, cache, amount validation and recovery controls.
import { venueService as live } from "../../src/core/utils/orderbookService/venue/service";

export function venueService() {
  if (new URLSearchParams(location.search).get("bookFixture") !== "1") return live();
  return {
    async book() {
      const response = await fetch("/fixture-simple-book");
      if (!response.ok) throw new Error("Fixture book unavailable");
      return response.json();
    },
  };
}
