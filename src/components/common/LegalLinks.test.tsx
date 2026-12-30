import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { SHELL } from "@/copy/shell";
import { LegalLinks } from "./LegalLinks";
import { LEGAL } from "@/lib/routes/legal";
import { LEGAL_DOCS } from "@/config/legal";

/*
 * Small component, two properties that are easy to lose in a refactor and
 * expensive to lose: the links must open in a new tab, and there must be one of
 * them per document with nothing hand-written.
 */

describe("LegalLinks", () => {
  it("renders one link per document, from the same source as the routes", () => {
    render(<LegalLinks />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(Object.keys(LEGAL_DOCS).length);
    for (const link of links) expect.soft(link).toHaveClass("text-text", "underline", "trade-focus");

    const hrefs = links.map((a) => a.getAttribute("href")).sort();
    expect(hrefs).toEqual(["/privacy", "/risks", "/terms"]);
  });

  it("is named for people who move by landmark", () => {
    render(<LegalLinks />);
    expect(screen.getByRole("navigation", { name: SHELL.legal })).toBeVisible();
  });

  it("uses each document's own title, so a rename cannot strand a label", () => {
    render(<LegalLinks />);
    for (const doc of Object.values(LEGAL_DOCS)) {
      expect(screen.getByRole("link", { name: doc.title })).toBeTruthy();
    }
  });

  it("opens in a NEW TAB, even though these are internal routes", () => {
    /*
      Learnings 5.10, and the reason is specific to this kind of app. A legal
      page is a reference lookup, not a destination. Navigating in place
      unmounts the whole client-rendered tree - market fetches re-run,
      websockets reopen, the chart rebuilds - so reading the privacy policy
      would cost the user their trading view. The test is whether they intend to
      come back, not whether the URL is ours.
    */
    render(<LegalLinks />);
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("target")).toBe("_blank");
      // rel is not optional on a _blank link.
      const rel = link.getAttribute("rel") ?? "";
      expect(rel).toContain("noreferrer");
      expect(rel).toContain("noopener");
    }
  });

  it("is labelled, so a screen reader can skip or find it", () => {
    render(<LegalLinks />);
    expect(screen.getByRole("navigation", { name: "Legal" })).toBeTruthy();
  });

  it("uses a plain anchor, not a router Link", () => {
    /*
      Deliberate, and the reason it needs stating: `<Link target="_blank">`
      works, but it renders inside a Router and this component is mounted in the
      settings modal and the nav drawer. A plain anchor keeps it usable from
      anywhere and cannot be quietly "fixed" into an in-place navigation, which
      is the behaviour 5.10 is about. Rendering here with NO router wrapper is
      what proves it.
    */
    expect(() => render(<LegalLinks />)).not.toThrow();
  });
});
