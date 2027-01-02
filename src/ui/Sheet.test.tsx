import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { Sheet } from "./Sheet";
import { Modal } from "./index";

function Harness({ onClose }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Sheet
        open={open}
        label="Buy PDEX?"
        onClose={
          onClose === undefined
            ? undefined
            : () => {
                onClose();
                setOpen(false);
              }
        }
      >
        <button autoFocus>First</button>
        <button>Last</button>
      </Sheet>
    </>
  );
}

describe("Sheet", () => {
  it("allows a follow-up tap on Keep in the account cancellation sheet", async () => {
    const keep = vi.fn();
    render(<Sheet open label="Cancel orders?"><button onClick={keep}>Keep</button><button>Cancel</button></Sheet>);
    await userEvent.tab();
    await userEvent.tab();
    fireEvent.click(screen.getByRole("button", { name: "Keep" }), { detail: 2 });
    expect(keep).toHaveBeenCalledOnce();
  });

  it("keeps the review open on the second click but allows a distinct backdrop dismissal", async () => {
    const close = vi.fn();
    render(<Harness onClose={close} />);
    const opener = screen.getByRole("button", { name: "Open" });
    await userEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Buy PDEX?" });
    const backdrop = dialog.parentElement!;
    fireEvent.click(backdrop, { detail: 2 });
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
    fireEvent.click(backdrop, { detail: 1 });
    expect(close).toHaveBeenCalledOnce();
    expect(opener).toHaveFocus();
  });

  it("blocks repeated activation on focused buttons without blocking typing or Tab", async () => {
    render(<Sheet open label="Review"><button autoFocus>Confirm</button><input aria-label="Note" /></Sheet>);
    const button = screen.getByRole("button", { name: "Confirm" });
    for (const key of ["Enter", " "]) {
      expect.soft(fireEvent.keyDown(button, { key, repeat: true })).toBe(false);
      expect(fireEvent.keyDown(button, { key, repeat: false })).toBe(true);
    }
    await userEvent.tab();
    const input = screen.getByRole("textbox");
    expect(input).toHaveFocus();
    expect(fireEvent.keyDown(input, { key: " ", repeat: true })).toBe(true);
  });

  it("is a labelled modal dialog that keeps the content's autofocus", async () => {
    render(<Harness onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog", { name: "Buy PDEX?" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
  });

  it("keeps Tab inside", async () => {
    render(<Harness onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Last" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
  });

  it("closes on Esc and puts focus back where it was", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("cannot be dismissed while something must not be interrupted", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

it("keeps both Tab directions inside a pending sheet with no enabled actions", async () => {
  render(<><button>Outside</button><Sheet open label="Pending"><button disabled>Wait</button></Sheet></>);
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveFocus();
  expect(dialog).toHaveClass("focus-visible:outline", "focus-visible:outline-2", "focus-visible:outline-text", "focus-visible:-outline-offset-4");
  dialog.focus();
  await userEvent.tab();
  expect(dialog).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(dialog).toHaveFocus();
});

it("moves backward from the panel to the last available action", async () => {
  render(<><button>Outside</button><Sheet open label="Review">
    <button>Confirm</button><button hidden>Unavailable</button>
  </Sheet></>);
  const dialog = screen.getByRole("dialog");
  dialog.focus();
  await userEvent.tab({ shift: true });
  expect(screen.getByRole("button", { name: "Confirm" })).toHaveFocus();
});

it("keeps Escape in a pending sheet inside a dismissible wallet dialog", async () => {
  const exitWallet = vi.fn();
  render(<Modal open title="Wallet" onClose={exitWallet}>
    <Sheet open label="Sending"><button autoFocus>Read details</button></Sheet>
  </Modal>);
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("button", { name: "Read details" })).toHaveFocus();
  expect(exitWallet).not.toHaveBeenCalled();
});

it("includes the closed details summary at the end of the keyboard cycle", async () => {
  render(<><button>Outside</button><Sheet open label="Setup">
    <button>Back</button><details><summary>Request details</summary><button>Inside details</button></details>
  </Sheet></>);
  const back = screen.getByRole("button", { name: "Back" });
  const summary = screen.getByText("Request details");
  back.focus();
  await userEvent.tab({ shift: true });
  expect(summary).toHaveFocus();
  await userEvent.tab();
  expect(back).toHaveFocus();
});
