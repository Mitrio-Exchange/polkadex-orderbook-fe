import { describe, expect, it } from "vitest";

import { BRAND } from "../src/config/brand";
import { brandHtml } from "./viteBrandHtml";

/** The plugin's hook, called the way Vite calls it. */
const transform = (html: string): string => {
  const plugin = brandHtml();
  const hook = plugin.transformIndexHtml as (h: string) => string;
  return hook(html);
};

describe("brandHtml", () => {
  it("fills every placeholder from the single source", () => {
    const out = transform(
      `<title>%BRAND_TITLE%</title><meta content="%BRAND_TAGLINE%"><link href="%BRAND_URL%"><meta content="%BRAND_NAME%"><meta content="%BRAND_OG_IMAGE%">`
    );
    expect(out).toContain(BRAND.name);
    expect(out).toContain(BRAND.tagline);
    expect(out).toContain(BRAND.domain);
    expect(out).not.toContain("%BRAND_");
  });

  it("THROWS on an unreplaced placeholder rather than shipping one", () => {
    /*
      The failure this exists to prevent: a build that succeeds and a share card
      that literally reads "%BRAND_NAME%". Nobody checks a link preview after a
      rename, so the build has to refuse.
    */
    expect(() => transform("<title>%BRAND_TITLE%</title><meta content='%BRAND_MISSING%'>")).toThrow();
  });

  it("names the offending placeholder in the error", () => {
    // "something is wrong with the HTML" would send someone reading the whole
    // file. The token is the one fact that locates it.
    try {
      transform("<meta content='%BRAND_NOPE%'>");
      throw new Error("expected it to throw");
    } catch (e) {
      expect(String((e as Error).message)).toContain("%BRAND_NOPE%");
    }
  });

  it("builds an absolute URL, because a relative og:image is ignored", () => {
    // Crawlers resolve og:image against nothing. A path-only value silently
    // produces a card with no image.
    const out = transform("<meta content='%BRAND_OG_IMAGE%'>");
    expect(out).toContain("https://");
    expect(out).toContain(BRAND.domain);
  });

  it("leaves html without placeholders untouched", () => {
    const html = "<html><body>nothing to do</body></html>";
    expect(transform(html)).toBe(html);
  });

  it("replaces every occurrence, not just the first", () => {
    // The name appears in og:title, og:site_name and twitter:title.
    const out = transform("%BRAND_NAME% %BRAND_NAME% %BRAND_NAME%");
    expect(out.split(BRAND.name).length - 1).toBe(3);
  });
});
