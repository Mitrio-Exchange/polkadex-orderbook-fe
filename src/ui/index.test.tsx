import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Modal } from "./index";

it("identifies open modal controls to assistive technology and trading shortcuts", () => {
  const view = render(<Modal open onClose={() => {}} title="Cancel waiting orders?">Review</Modal>);
  expect(screen.getByRole("dialog", {name:"Cancel waiting orders?"})).toHaveAttribute("aria-modal","true");
  view.rerender(<Modal open={false} onClose={() => {}} title="Cancel waiting orders?">Review</Modal>);
  expect(screen.queryByRole("dialog")).toBeNull();
});
