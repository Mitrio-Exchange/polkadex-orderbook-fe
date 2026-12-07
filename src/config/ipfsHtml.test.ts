import { describe, expect, it } from "vitest";
import { brandHtml } from "../../scripts/viteBrandHtml";
import html from "../../index.html?raw";

function artifact(ipfs: boolean) {
  const plugin = brandHtml({ ipfs });
  const hook = plugin.transformIndexHtml as { handler: (html: string) => string };
  const result = hook.handler(html);
  let manifest: any;
  (plugin.generateBundle as Function).call({ emitFile: (file: { source: string }) => { manifest = JSON.parse(file.source); } });
  return { document: new DOMParser().parseFromString(result, "text/html"), manifest, result };
}

describe("portable document and install metadata", () => {
  it("keeps hosted share metadata without contacting a font service", () => {
    const { document, manifest } = artifact(false);
    expect(document.querySelector('link[rel="canonical"]')).not.toBeNull();
    expect(document.querySelector('link[href*="fonts.googleapis.com"], link[href*="fonts.gstatic.com"]')).toBeNull();
    expect(manifest.start_url).toBe("/markets");
  });
  it("does not send an IPFS installation to the gateway root or a central brand site", () => {
    const { document, manifest, result } = artifact(true);
    expect(manifest.start_url).toBe("./#/markets");
    expect(manifest.scope).toBe("./");
    expect(manifest.icons.every((icon: { src: string }) => icon.src.startsWith("./"))).toBe(true);
    expect(document.querySelector('link[rel="canonical"], meta[property="og:url"]')).toBeNull();
    expect(document.querySelector('link[href^="https:"]')).toBeNull();
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute("content")).toBeTruthy();
    expect(result).not.toMatch(/%BRAND_[A-Z_]+%/);
    for (const link of document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')) {
      expect(link.getAttribute("href")).toMatch(/^%BASE_URL%/);
    }
  });
});

it("puts an enforcing policy before fetchable IPFS resources", () => {
  const { document } = artifact(true);
  const policy = document.head.querySelector('meta[http-equiv="Content-Security-Policy"]');
  expect(policy).not.toBeNull();
  expect(policy!.getAttribute("content")?.split("; ")).toEqual(expect.arrayContaining([
    "font-src 'self'", "default-src 'self'", "object-src 'none'",
    "base-uri 'self'", "script-src 'self' 'wasm-unsafe-eval'",
  ]));
  expect(policy!.getAttribute("content")).not.toContain("frame-ancestors");
  expect(policy!.compareDocumentPosition(document.querySelector("link")!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(artifact(false).document.querySelector('meta[http-equiv="Content-Security-Policy"]')).toBeNull();
});
