import app from "../../App.tsx?raw";
import { describe, expect, it } from "vitest";

import { APP_PATHS, isAppPath } from "./appPaths";
import { LEGACY_ROUTES } from "./wallet";

describe("the app's paths", () => {
  it("are the paths App.tsx registers", () => {
    // App.tsx types two paths as literals; each must be in the list.
    const literals = [...app.matchAll(/<Route path="(\/[a-z]+)"/g)].map((m) => m[1]).filter((p) => p !== "/" && p !== "/trading");
    expect(literals.length).toBeGreaterThan(0);
    for (const p of literals) expect(APP_PATHS).toContain(p);
  });

  it("name pages, not redirects", () => {
    for (const from of Object.keys(LEGACY_ROUTES)) expect(isAppPath(from)).toBe(false);
    expect(isAppPath("/rewards")).toBe(false);
    // Positive twin.
    expect(isAppPath("/markets")).toBe(true);
    expect(isAppPath("/trading/PDEXUSDT")).toBe(true);
  });
});

it("recognises the standalone demo as an app destination", () => {
  expect(isAppPath("/demo")).toBe(true);
});

it("recognises the Home page as a link destination", () => {
  expect(isAppPath("/")).toBe(true);
});

it("recognises the independent exit route",()=>{expect(isAppPath("/exit")).toBe(true);});

it("recognises the static help destination", () => {
  expect(isAppPath("/help")).toBe(true);
});
