import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import { Sheet } from "./Sheet";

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
