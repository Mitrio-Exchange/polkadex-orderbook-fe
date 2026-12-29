import { render, screen } from "@testing-library/react";
import { Maintenance } from "./Maintenance";

it("labels the app closure and keeps the operator's status visible", () => {
  render(<Maintenance message="Back at noon." />);
  expect(screen.getByRole("heading", { name: "This app is closed for maintenance" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Back at noon.");
});

it("offers the independent exit even when maintenance blocks the live exchange",()=>{
  render(<Maintenance message="Offline" />);
  expect(screen.getByRole("link",{name:"Take coins out directly"})).toHaveAttribute("href","/exit");
});

it("links to the legal disclosures while trading is closed", () => {
  render(<Maintenance message="Offline" />);
  expect(screen.getByRole("link", { name: "Trading risks" })).toHaveAttribute("href", "/risks");
});

it("keeps the direct exit underlined in the text colour during maintenance", () => {
  render(<Maintenance message="Offline" />);
  const exit = screen.getByRole("link", { name: "Take coins out directly" });
  expect(exit).toHaveClass("text-text", "underline");
  expect(exit).not.toHaveClass("text-accent-2");
});
