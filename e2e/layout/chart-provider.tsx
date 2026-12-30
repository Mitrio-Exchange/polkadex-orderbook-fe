export const chartConfigured = () => true;
let reads = 0;
export const fetchHistory = async ({ resolution }: { resolution: string }) => {
  if (new URLSearchParams(location.search).has("longChart")) {
    reads++;
    if (reads === 2) return { kind: "error", message: "offline", status: null };
    const bars = resolution === "1D"
      ? [{ time: 1758412800, open: 1, high: 2, low: 1, close: 1.23456789, volume: 1 }]
      : [1758470400, 1758481200].map((time, index) => ({
          time, open: 1e-8, high: 2e-8, low: 1e-8,
          close: index === 0 ? 1.1e-8 : reads === 1 ? 1.25e-8 : 1.3e-8, volume: 1,
        }));
    return { kind: "bars", bars, dropped: 0, status: 200 };
  }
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
