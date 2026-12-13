export const chartConfigured = () => true;
let reads = 0;
export const fetchHistory = async () => {
  if (new URLSearchParams(location.search).has("busyChart") && ++reads !== 2) {
    return { kind: "error", message: "limited", status: 429 };
  }
  if (new URLSearchParams(location.search).has("busyChart") ||
      new URLSearchParams(location.search).has("recoverChart") && ++reads === 2) {
    const bars = [1758470400, 1758481200].map(time => ({
      time, open: 1, high: 3, low: 0.5, close: 2, volume: 1,
    }));
    return { kind: "bars", bars, dropped: 0, status: 200 };
  }
  return { kind: "error", message: "offline", status: null };
};
