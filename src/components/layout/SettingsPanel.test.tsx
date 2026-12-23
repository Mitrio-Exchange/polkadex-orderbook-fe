import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { SHELL } from "@/copy/shell";
import { SettingsPanel } from "./SettingsPanel";
import { Select } from "@/ui";

/*
 * Review 2026-11-18, 3.1 C8. The language select had no handler and the app
 * has no translations, so choosing a language did nothing. It is removed.
 */
describe("settings", () => {
  it("offers no language control", () => {
    render(<MemoryRouter><SettingsPanel open onClose={() => undefined} /></MemoryRouter>);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText("Price rise and fall colors")).toBeVisible();
    // The panel itself rendered: its working controls are there.
    expect(screen.getAllByRole("button").length).toBeGreaterThan(1);
  });

  it("the probe finds a select when there is one", () => {
    // Rule 12: the same query, on the same component the old control used.
    render(<Select aria-label="probe"><option>a</option></Select>);
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });
});

it("keeps Advanced review on by default and persists only an explicit opt-out", async () => {
  const show = () => render(<MemoryRouter><SettingsPanel open onClose={() => undefined} /></MemoryRouter>);
  const option = () => screen.getByRole("checkbox", { name: /^Place orders without review/ });
  const first = show();
  expect(option()).not.toBeChecked();
  fireEvent.click(option());
  expect(option()).toBeChecked();
  first.unmount(); show();
  expect(option()).toBeChecked();
  fireEvent.click(option());
  expect(option()).not.toBeChecked();
});

it("reports an unsaved opt-out and keeps review enabled", () => {
  render(<MemoryRouter><SettingsPanel open onClose={() => undefined} /></MemoryRouter>);
  const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  try {
    const option = screen.getByRole("checkbox", { name: /^Place orders without review/ });
    fireEvent.click(option);
    expect(option).not.toBeChecked();
    expect(screen.getByRole("alert")).toHaveTextContent("We could not save this setting");
  } finally { save.mockRestore(); }
});

it("names each theme and price color choice after what it sets", () => {
  render(<MemoryRouter><SettingsPanel open onClose={() => undefined} /></MemoryRouter>);
  expect(screen.getByRole("dialog", { name: SHELL.settings })).toBeVisible();
  expect(screen.getByText(SHELL.appearance)).toBeVisible();
  const choose = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const root = document.documentElement;
  choose(SHELL.redUp);
  expect(root).toHaveAttribute("data-updown", "redup");
  choose(SHELL.greenUp);
  expect(root).not.toHaveAttribute("data-updown", "redup");
  choose(SHELL.light);
  expect(root).toHaveAttribute("data-theme", "light");
  choose(SHELL.dark);
  expect(root).toHaveAttribute("data-theme", "dark");
});
