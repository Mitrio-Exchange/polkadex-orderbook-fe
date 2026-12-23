import { render, screen } from "@testing-library/react";
import { SHELL } from "@/copy/shell";
import { ExportCsvButton } from "./ExportCsvButton";

const props = { rows: [{ id: 1 }], headers: ["Id"], toRow: (row: { id: number }) => [String(row.id)], filenameLabel: "orders" };

it("names itself unless the page gives it a name", () => {
  const { rerender } = render(<ExportCsvButton {...props} />);
  expect(screen.getByRole("button", { name: SHELL.exportCsv })).toBeEnabled();
  rerender(<ExportCsvButton {...props} label="Save waiting orders" />);
  expect(screen.getByRole("button", { name: "Save waiting orders" })).toBeEnabled();
});
