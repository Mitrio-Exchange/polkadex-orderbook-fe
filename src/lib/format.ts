export const trunc = (addr?: string, head = 6, tail = 4): string =>
  !addr ? "" : addr.length <= head + tail ? addr : `${addr.slice(0, head)}…${addr.slice(-tail)}`;

export const num = (v: number | string | undefined, dp = 4): string => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  if (n === undefined || n === null || Number.isNaN(n)) return "0";
  return n.toLocaleString("en-US", { maximumFractionDigits: dp });
};

export const usd = (v: number | string | undefined): string => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  if (!n || Number.isNaN(n)) return "$0.00";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
};

export const pct = (v: number | string | undefined): string => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  if (n === undefined || Number.isNaN(n as number)) return "0.00%";
  return `${(n as number) >= 0 ? "+" : ""}${(n as number).toFixed(2)}%`;
};

export const copy = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};
