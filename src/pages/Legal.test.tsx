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
  for (const [Page, own] of [[Terms, "/terms"], [Privacy, "/privacy"], [Risks, "/risks"]] as const) {
    index.rerender(tree(Page));
    expect(screen.getByText(/interim wording/i)).toBeVisible();
    for (const path of ["/terms", "/privacy", "/risks", "/help"].filter(path => path !== own)) {
      expect(screen.getAllByRole("link").some(link => link.getAttribute("href") === path)).toBe(true);
    }
  }
});
