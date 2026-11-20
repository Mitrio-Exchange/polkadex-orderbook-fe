// Static releases use hash routes: the host only has to serve the directory.
// No gateway, release CID or network is chosen here.
export const isIpfsMode = (mode: string): boolean => mode === "ipfs";

export const routeHref = (path: string, mode: string = import.meta.env.MODE): string =>
  isIpfsMode(mode) ? `#${path}` : path;

// A path gateway shares local keys and recovery records with unrelated CIDs.
// Subdomain gateways and dedicated DNSLink origins avoid that shared namespace.
export const isSharedGatewayPath = (path: string): boolean => {
  try { return /^\/(ipfs|ipns)(\/|$)/i.test(decodeURIComponent(path).replace(/[/\\]+/g, "/")); }
  catch { return true; }
};

export const ipfsBuildProblems = (config: Record<string, string>): string[] => {
  const problems: string[] = [];
  const endpoint = (key: string, protocol: string, optional = false) => {
    const value = (config[key] ?? "").trim();
    if (optional && !value) return;
    try {
      const url = new URL(value);
      if (!value.startsWith(`${protocol}//`) || /\s/.test(value) || url.protocol !== protocol ||
        !url.hostname || url.username || url.password || url.search || url.hash) throw new Error();
    } catch {
      // Name the setting, never echo a possibly credential-bearing value.
      problems.push(`${key} must be an absolute ${protocol}// URL without credentials, query or fragment`);
    }
  };
  endpoint("VENUE_GATEWAY_URL", "https:");
  endpoint("VENUE_GATEWAY_WS_URL", "wss:", true);
  endpoint("VENUE_RPC_URL", "wss:");
  // Optional: empty means no indexer. A static build has no proxy, so a set one is absolute https.
  endpoint("INDEXER_URL", "https:", true);
  for (const key of ["SERVER_BASE_URL", "FAUCET_URL"]) {
    if (config[key]?.trim()) problems.push(`${key} must be empty: this feature needs a server proxy`);
  }
  if (config.ENABLE_FAUCET !== "false") problems.push("ENABLE_FAUCET must be false: IPFS has no faucet proxy");
  return problems;
};
