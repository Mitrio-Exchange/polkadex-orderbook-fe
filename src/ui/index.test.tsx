import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Button, Modal } from "./index";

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
