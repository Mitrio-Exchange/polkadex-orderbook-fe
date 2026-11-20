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

  it("forbids framing and sniffing, and reports what the policy would block", () => {
    for (const header of ["X-Content-Type-Options \"nosniff\"", "X-Frame-Options \"DENY\"", "Referrer-Policy", "Strict-Transport-Security"]) {
      expect(HEADERS).toContain(header);
    }
    expect(HEADERS).toMatch(/Content-Security-Policy-Report-Only ".*frame-ancestors 'none'.*"/);
  });
});
