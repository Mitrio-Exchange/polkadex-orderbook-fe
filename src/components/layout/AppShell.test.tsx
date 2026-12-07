import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { desktopNav } from "@/lib/routes/nav";
import { AppShell } from "./AppShell";

vi.mock("./Header", () => ({ Header: () => null }));
vi.mock("./SettingsPanel", () => ({ SettingsPanel: () => null }));
vi.mock("@/features/connect/ConnectWallet", () => ({ ConnectWallet: () => null }));
vi.mock("@/components/common/ConnectionBanner", () => ({ ConnectionBanner: () => null }));

it("gives the mobile bar the four primary desktop links and marks the current page", () => {
  render(<MemoryRouter initialEntries={["/markets"]}><AppShell /></MemoryRouter>);
  const bar = within(screen.getByRole("navigation", { name: "Main pages" }));
  const links = bar.getAllByRole("link");
  expect(links.map(link => [link.textContent, link.getAttribute("href")]))
    .toEqual(desktopNav().slice(0, 4).map(item => [item.label, item.to]));
  expect(bar.getByRole("link", { name: "Markets" })).toHaveAttribute("aria-current", "page");
  expect(bar.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
});
