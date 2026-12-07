import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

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
