import type { Plugin } from "vite";

import { ipfsPolicy } from "./ipfsPolicy.mjs";
import { BRAND } from "../src/config/brand";

/**
 * Inject brand metadata into index.html at build time.
 *
 * WHY THIS EXISTS
 * index.html carried this comment, and it was wrong:
 *
 *   "Brand-free on purpose: Vite cannot read TS at HTML transform time, so the
 *    real title and description are set at runtime in main.tsx."
 *
 * Vite can. `vite.config.ts` already imports `./src/config/envKeys`, which is
 * TypeScript, so the constraint that shaped this file never existed.
 *
 * WHAT IT COST
 * Crawlers do not run JavaScript. A title set in `main.tsx` is invisible to
 * every link preview, so sharing the site in Slack, Telegram, X or iMessage
 * produced a bare URL with no name, no description and no image - on a product
 * whose growth depends on being shared by traders.
 *
 * Runtime titling stays for client-side route changes, which crawlers never see
 * and users always do. This handles the first paint and the preview.
 *
 * WHY NOT JUST TYPE THE NAME INTO index.html
 * It would be a second source of truth that `scripts/check-brand.sh` cannot
 * verify, and the name has changed three times. This keeps `brand.ts` the only
 * place a rename edits.
 */
/**
 * The web app manifest, generated rather than committed.
 *
 * A `public/site.webmanifest` containing the name would be a second source of
 * truth that `check-brand.sh` cannot see - it scans `src` and `index.html`, not
 * `public`. That is exactly how the favicon stayed two brands out of date.
 */
const manifest = (ipfs: boolean) =>
  JSON.stringify(
    {
      name: BRAND.name,
      short_name: BRAND.shortName,
      description: BRAND.tagline,
      // Not "/". The app redirects / to /markets, so a PWA launching at the
      // root would take a redirect on every cold start.
      start_url: ipfs ? "./#/markets" : "/markets",
      scope: ipfs ? "./" : "/",
      display: "standalone",
      background_color: "#06070a",
      theme_color: "#06070a",
      icons: [
        { src: `${ipfs ? "./" : "/"}favicon.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" },
        { src: `${ipfs ? "./" : "/"}apple-touch-icon.png`, sizes: "180x180", type: "image/png" },
      ],
    },
    null,
    2
  );

export function brandHtml({ ipfs = false }: { ipfs?: boolean } = {}): Plugin {
  const url = `https://${BRAND.domain}`;

  const tokens: Record<string, string> = {
    "%BRAND_NAME%": BRAND.name,
    "%BRAND_TAGLINE%": BRAND.tagline,
    "%BRAND_URL%": url,
    "%BRAND_TITLE%": BRAND.titleTemplate(),
    "%BRAND_OG_IMAGE%": `${url}/og.png`,
  };

  return {
    name: "brand-html",
    /*
      ORDER, NOT ENFORCE. This used to be `enforce: "pre"` with a comment saying
      that cleared the placeholders "before any other HTML plugin sees them".
      It did not: in Vite 5, `enforce` orders a plugin's other hooks but
      `transformIndexHtml` only runs early when the HOOK carries `order: "pre"`.
      So Vite's own HTML pass reached `<link rel="canonical" href="%BRAND_URL%">`
      first, tried to decode `%BR` as a URL escape, and threw "URI malformed" -
      every production build failed from 2026-09-14, the day the canonical link
      was added. Nothing noticed, because nothing ran a build: tests, tsc and
      the dev server all pass through this hook in a different order.
    */
    enforce: "pre",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
      // An immutable release cannot know its future CID or gateway URL. Do not
      // declare the central brand site canonical or load its share image.
      let out = ipfs ? html.replace(/<(?:link|meta)\b[^>]*\bdata-hosted-only\b[^>]*>/g, "") : html;
      out = out.replace("<!-- IPFS_CONTENT_POLICY -->", ipfs
        ? `<meta http-equiv="Content-Security-Policy" content="${ipfsPolicy}" />`
        : "");
      for (const [token, value] of Object.entries(tokens)) {
        out = out.split(token).join(value);
      }

      /*
        Fail loudly on an unreplaced placeholder rather than shipping a page
        whose share card literally reads "%BRAND_NAME%". A build that succeeds
        with broken metadata is the failure mode this whole file exists to
        prevent, and nobody checks a preview card after a rename.
      */
      const leftover = out.match(/%BRAND_[A-Z_]+%/g);
      if (leftover) {
        throw new Error(
          `brand-html: unreplaced placeholder(s) in index.html: ${[...new Set(leftover)].join(", ")}`
        );
      }
      return out;
      },
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "site.webmanifest",
        source: manifest(ipfs),
      });
    },
  };
}
