// INDEXER_URL, the SubQuery GraphQL endpoint History reads from (docs/INDEXER.md), declared in
// envKeys.ts. Empty means "no indexer": a supported state that History states, never an error.
//
// The resolver is pure and tested; `indexerSetting` is the one read of the bundle's value.

export type IndexerSetting =
  | { state: "none" }
  | { state: "ready"; url: string }
  | { state: "invalid"; problem: string };

// An absolute http(s) URL without credentials, query or fragment, or a path on the page's own
// origin (a proxy forwards it). The problem names the setting and never echoes the value, which
// might carry a credential.
export const resolveIndexerUrl = (raw: string | undefined): IndexerSetting => {
  const value = (raw ?? "").trim();
  if (value === "") return { state: "none" };
  const problem = { state: "invalid", problem: "INDEXER_URL must be an absolute http(s) URL or a path starting with /" } as const;
  if (/\s/.test(value)) return problem;
  if (value.startsWith("/")) {
    // Resolved against a fixed base, a path must stay on that base's origin and carry no query,
    // fragment or backslash: "/\\host" or "/\host" would leave the page's origin in a browser.
    if (/[\\?#]/.test(value) || value.startsWith("//")) return problem;
    try {
      const base = "https://same-origin.invalid";
      const url = new URL(value, base);
      return url.origin === base && url.pathname === value ? { state: "ready", url: value } : problem;
    } catch {
      return problem;
    }
  }
  try {
    const url = new URL(value);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname || url.username ||
      url.password || url.search || url.hash || !/^https?:\/\//.test(value)) return problem;
    return { state: "ready", url: value };
  } catch {
    return problem;
  }
};

export const indexerSetting: IndexerSetting = resolveIndexerUrl(import.meta.env.VITE_INDEXER_URL);
