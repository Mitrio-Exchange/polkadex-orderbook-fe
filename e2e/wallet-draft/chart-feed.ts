import { chartConfigured as configured } from "../../src/lib/chart/datafeed";
export { fetchHistory } from "../../src/lib/chart/datafeed";

// Only the Advanced chart opts into intercepted same-origin history reads.
// Keep the setting across navigation that removes the fixture parameters.
const enabled = new URLSearchParams(location.search).get("chartFeed") === "1";
export const chartConfigured = () => enabled || configured();
