import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Button, Modal, Segmented } from "./index";

it("identifies open modal controls to assistive technology and trading shortcuts", () => {
  const view = render(<Modal open onClose={() => {}} title="Cancel waiting orders?">Review</Modal>);
  expect(screen.getByRole("dialog", {name:"Cancel waiting orders?"})).toHaveAttribute("aria-modal","true");
  view.rerender(<Modal open={false} onClose={() => {}} title="Cancel waiting orders?">Review</Modal>);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("gives a removal the failure color, and a trade the color of its side", () => {
  // The price setting swaps the last two and leaves the first alone (#388).
  render(<><Button variant="danger">Remove</Button><Button variant="buy">Buy</Button><Button variant="sell">Sell</Button></>);
  expect(screen.getByRole("button", { name: "Remove" })).toHaveClass("bg-failure");
  expect(screen.getByRole("button", { name: "Buy" })).toHaveClass("bg-up");
  expect(screen.getByRole("button", { name: "Sell" })).toHaveClass("bg-down");
});

it("keeps the primary fill behind its white label on hover", () => {
  render(<Button>Connect wallet</Button>);
  const action = screen.getByRole("button", { name: "Connect wallet" });
  expect(action).toHaveClass("bg-accent", "text-on-accent");
  expect(action).not.toHaveClass("hover:bg-accent-2");
});

it.each(["buy", "sell", "danger"] as const)("keeps the %s label readable without brightening its fill on hover", variant => {
  render(<Button variant={variant}>Confirm</Button>);
  const button = screen.getByRole("button", { name: "Confirm" });
  expect(button).toHaveClass("primary-action");
  expect(button).toHaveClass("text-on-action");
  expect(button).not.toHaveClass("text-white");
  expect(button).not.toHaveClass("hover:brightness-110");
});

it("uses trade fills only on selected side segments and preserves the standalone switch", () => {
  const items = [
    { value: "Bid", label: "Buy", side: "buy" as const },
    { value: "Ask", label: "Sell", side: "sell" as const },
  ];
  const view = render(<Segmented value="Bid" items={items} onChange={() => {}} />);
  expect(screen.getByRole("button", { pressed: true })).toHaveClass("bg-up", "text-on-action");
  expect(screen.getByRole("button", { pressed: false })).toHaveClass("text-muted");
  view.rerender(<Segmented value="Ask" items={items} onChange={() => {}} />);
  expect(screen.getByRole("button", { pressed: true })).toHaveClass("bg-down", "text-on-action");
  expect(screen.getByRole("button", { pressed: false })).toHaveClass("text-muted");
  view.rerender(<Segmented value="dark" items={[{ value: "dark", label: "Dark" }]} onChange={() => {}} />);
  expect(screen.getByRole("button", { pressed: true })).toHaveClass("bg-accent", "text-on-accent");
});

it("switches standalone labels and fills together without fading through low contrast", () => {
  render(<Segmented value="dark" items={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} onChange={() => {}} />);
  for (const segment of screen.getAllByRole("button")) {
    expect(segment).toHaveClass("motion-safe:transition-shadow");
    expect(segment).not.toHaveClass("transition");
  }
});

it("reserves pink for the primary action beside a direction switch", () => {
  const items = [{ value: "in", label: "Add funds" }, { value: "out", label: "Send to wallet" }];
  render(<Segmented besidePrimary value="in" items={items} onChange={() => {}} />);
  const selected = screen.getByRole("button", { pressed: true });
  expect(selected).toHaveClass("bg-surface-2", "text-text", "border-current");
  expect(selected).not.toHaveClass("bg-accent");
  expect(selected.parentElement).toHaveClass("bg-surface");
  expect(screen.getByRole("button", { pressed: false })).toHaveClass("text-muted");
});
