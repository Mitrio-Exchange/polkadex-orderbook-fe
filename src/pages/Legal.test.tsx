import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Privacy, Terms } from "./Legal";

vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: vi.fn() }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: vi.fn() }));

it.each([Privacy, Terms])("names Markets as the legal page's return destination", Page => {
  render(<MemoryRouter><Page /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "Back to Markets" })).toHaveAttribute("href", "/markets");
});

it("lists the risk disclosure and gives each document links to its siblings and Help", async () => {
  const { Legal, Risks } = await import("./Legal");
  const tree = (Page: typeof Legal) => <MemoryRouter><Page /></MemoryRouter>;
  const index = render(tree(Legal));
  expect(screen.getByRole("link", { name: /trading risks/i })).toHaveAttribute("href", "/risks");
  for (const card of screen.getAllByRole("link")) {
    expect.soft(card).toHaveClass("trade-focus");
    expect.soft(card.querySelector(".font-semibold")).toHaveClass("text-text", "underline");
  }
  for (const [Page, own] of [[Terms, "/terms"], [Privacy, "/privacy"], [Risks, "/risks"]] as const) {
    index.rerender(tree(Page));
    expect(screen.getByText(/interim wording/i)).toBeVisible();
    for (const link of screen.getAllByRole("link")) {
      expect.soft(link).toHaveClass("text-text", "underline", "trade-focus");
    }
    for (const path of ["/terms", "/privacy", "/risks", "/help"].filter(path => path !== own)) {
      expect(screen.getAllByRole("link").some(link => link.getAttribute("href") === path)).toBe(true);
    }
  }
});

it("lets readers check current US sanctions programs and listed parties from the terms", () => {
  render(<MemoryRouter><Terms /></MemoryRouter>);
  for (const [name, href] of [
    ["US sanctions programs", "https://ofac.treasury.gov/sanctions-programs-and-country-information"],
    ["Search sanctions lists", "https://sanctionssearch.ofac.treas.gov/"],
  ]) {
    const reference = screen.getByRole("link", { name });
    expect(reference).toHaveAttribute("href", href);
    expect(reference).toHaveAttribute("target", "_blank");
    expect.soft(reference).toHaveClass("text-text", "underline", "trade-focus");
    expect(reference.getAttribute("rel")).toContain("noreferrer");
  }
});
