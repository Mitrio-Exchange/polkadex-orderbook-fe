import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Privacy, Terms } from "./Legal";

vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: vi.fn() }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: vi.fn() }));

it.each([Privacy, Terms])("names Markets as the legal page's return destination", Page => {
  render(<MemoryRouter><Page /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "Back to Markets" })).toHaveAttribute("href", "/markets");
});
