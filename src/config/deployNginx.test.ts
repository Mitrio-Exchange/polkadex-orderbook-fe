import { describe, expect, it } from "vitest";
import NGINX from "../../deploy/nginx.conf.example?raw";
import HEADERS from "../../deploy/security-headers.conf?raw";

const INCLUDE = "include /etc/nginx/mm-security-headers.conf;";
// Each `location` block of the server, from its line to its closing brace.
const locations = NGINX.split("\n  location ").slice(1).map((b) => `location ${b.slice(0, b.indexOf("\n  }"))}`);

describe("the nginx example a deployment starts from", () => {
  it("forwards /v1 to the gateway on the page's origin, WebSocket upgrades included", () => {
    const gateway = locations.find((b) => b.startsWith("location /v1/ {"));
    expect(gateway).toBeDefined();
    expect(gateway).toMatch(/proxy_http_version 1\.1;/);
    expect(gateway).toMatch(/proxy_set_header Upgrade \$http_upgrade;/);
    expect(gateway).toMatch(/proxy_set_header Connection \$connection_upgrade;/);
    expect(NGINX).toMatch(/map \$http_upgrade \$connection_upgrade \{/);
  });

  it("sends the security headers from the server and from every block that sets its own", () => {
    expect(NGINX.slice(0, NGINX.indexOf("\n  location "))).toContain(INCLUDE);
    for (const block of locations.filter((b) => b.includes("add_header"))) expect(block).toContain(INCLUDE);
  });

  it("forbids framing and sniffing, and enforces the response policy including on errors", () => {
    for (const header of ["X-Content-Type-Options \"nosniff\"", "X-Frame-Options \"DENY\"", "Referrer-Policy", "Strict-Transport-Security"]) {
      expect(HEADERS).toContain(header);
    }
    const policy = HEADERS.match(/^add_header Content-Security-Policy "([^"]+)" always;/m)?.[1];
    expect(policy).toBeDefined();
    expect(policy?.split("; ")).toEqual(expect.arrayContaining([
      "frame-ancestors 'none'", "object-src 'none'", "font-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
    ]));
  });
});

it("lists hosted service origins without granting every HTTPS or WebSocket origin access", () => {
  const value = HEADERS.match(/^add_header Content-Security-Policy "([^"]+)" always;/m)?.[1];
  const directive = (name: string) => value?.split("; ").find(part => part.startsWith(name + " "))?.split(" ").slice(1);
  const connect = directive("connect-src");
  expect(connect).toEqual(expect.arrayContaining([
    "'self'", "wss://rpc.polkadex.ee", "wss://polkadex-testnet.polkadex.ee",
    "https://ethereum-sepolia-rpc.publicnode.com", "https://rpc.sepolia.org",
    "https://hyperbridge-paseo-rpc.blockops.network", "wss://relay.walletconnect.org",
  ]));
  expect(connect).not.toContain("https:");
  expect(connect).not.toContain("wss:");
  expect(directive("frame-src")).toEqual(expect.arrayContaining([
    "https://verify.walletconnect.com", "https://secure.walletconnect.org",
  ]));
  expect(directive("frame-src")).not.toContain("https:");
});
