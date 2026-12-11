import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Modal } from "./index";

function TwoDialogs() {
  const [wallet, setWallet] = useState(false);
  const [details, setDetails] = useState(false);
  return <>
    <button onClick={() => setWallet(true)}>Open wallet</button>
    <Modal open={wallet} title="Wallet" onClose={() => setWallet(false)}>
      <button onClick={() => setDetails(true)}>Show details</button>
      <button>Continue</button>
      <button disabled>Unavailable</button>
      <Modal open={details} title="Details" onClose={() => setDetails(false)}>
        <input autoFocus aria-label="Label" />
      </Modal>
    </Modal>
    <button>After wallet</button>
  </>;
}

describe("keyboard navigation in a modal", () => {
  it("moves focus into the wallet when opened using the keyboard", async () => {
    render(<TwoDialogs />);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    const dialog = screen.getByRole("dialog", { name: "Wallet" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });

  it("cycles from either end and skips the disabled action", async () => {
    render(<TwoDialogs />);
    await userEvent.click(screen.getByRole("button", { name: "Open wallet" }));
    const wallet = within(screen.getByRole("dialog", { name: "Wallet" }));
    const first = wallet.getByRole("button", { name: "Close" });
    const last = wallet.getByRole("button", { name: "Continue" });
    first.focus();
    await userEvent.tab({ shift: true });
    expect(last).toHaveFocus();
    await userEvent.tab();
    expect(first).toHaveFocus();
  });

  it("keeps the parent open on Escape in a nested dialog and returns focus at each level", async () => {
    render(<TwoDialogs />);
    const opener = screen.getByRole("button", { name: "Open wallet" });
    await userEvent.click(opener);
    const details = screen.getByRole("button", { name: "Show details" });
    await userEvent.click(details);
    const name = screen.getByRole("textbox", { name: "Label" });
    expect(name).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Wallet" })).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "Details" })).toBeNull();
    expect(details).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("returns focus after closing with the close button", async () => {
    render(<TwoDialogs />);
    const opener = screen.getByRole("button", { name: "Open wallet" });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });
});
