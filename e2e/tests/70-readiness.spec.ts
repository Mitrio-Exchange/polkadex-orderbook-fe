// Every route, signed out and signed in, at desktop and phone width: what it says, whether it
// scrolls sideways on a phone, and what the console reports while it loads.
import { expect, test } from "@playwright/test";

import { close, hasStorage, open, said } from "../lib/app";
import type { Role } from "../lib/env";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
const ROUTES = ["/markets", "/trading/UnitVQ", "/trading/UnitVQ?view=simple", "/trading/NOPE", "/wallet", "/wallet/deposit",
  "/wallet/withdraw", "/wallet/transfer", "/wallet/activity", "/wallet/accounts", "/wallet/bridge", "/swap", "/faucet", "/rewards"];
const PHONE = { width: 390, height: 844 };

for (const signedIn of [false, true]) {
  for (const viewport of [{ width: 1440, height: 900 }, PHONE]) {
    const label = `${signedIn ? "signed in" : "signed out"} at ${viewport.width}px`;
    test(`every route renders ${label}`, async ({ browser }, info) => {
      test.skip(signedIn && !hasStorage("fe1"), "no account set up");
      test.setTimeout(6 * 60_000);
      const app = await open(browser, { roles: ROLES, storage: signedIn ? "fe1" : undefined, viewport });
      const wide: string[] = [];
      try {
        for (const route of ROUTES) {
          const before = app.diag.length;
          await app.page.goto(route);
          await app.page.waitForTimeout(6000);
          const overflow = await app.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (overflow > 1) wide.push(`${route} +${overflow}px`);
          await said(app.page, info, `${route.replace(/[/?=]/g, "_")}`);
          const errors = app.diag.slice(before).filter((d) => d.kind !== "http" || !d.url?.includes("/datafeed"));
          info.annotations.push({ type: route, description: `${errors.length} diagnostics; ${errors.slice(0, 3).map((d) => d.text).join(" | ")}` });
        }
        info.annotations.push({ type: "sideways scroll", description: wide.join(", ") || "none" });
        if (viewport === PHONE) expect.soft(wide, "routes that scroll sideways on a phone").toEqual([]);
        expect.soft(app.diag.filter((d) => d.kind === "pageerror"), "uncaught page errors").toEqual([]);
      } finally { await close(app, info); }
    });
  }
}
