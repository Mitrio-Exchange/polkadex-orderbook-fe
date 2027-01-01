// The wallet-draft refresh cases control the response, keeping the app's query and cache.
import { venueService as live } from "../../src/core/utils/orderbookService/venue/service";

export function venueService() {
  if (new URLSearchParams(location.search).get("deviceFixture") !== "refresh") return live();
  return {
    async deviceAccess(main: string) {
      const response = await fetch("/fixture-device-access");
      if (!response.ok) throw new Error("Fixture read unavailable");
      const { block } = await response.json();
      return {
        main, block, maxProxies: 7, dailyWindow: "7200",
        devices: [{ address: "0x" + "22".repeat(32), scope: null }],
      };
    },
  };
}
