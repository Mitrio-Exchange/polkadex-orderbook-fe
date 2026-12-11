import { StrictMode, useState } from "react";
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

it("preserves the password field's autofocus under StrictMode and restores the opener on close", async () => {
  function Unlock() {
    const [open, setOpen] = useState(false);
    return <><button onClick={() => setOpen(true)}>Unlock</button>
      <Modal open={open} title="Unlock wallet" onClose={() => setOpen(false)}>
        <input autoFocus aria-label="Password" type="password" />
      </Modal></>;
  }
  render(<StrictMode><Unlock /></StrictMode>);
  const opener = screen.getByRole("button", { name: "Unlock" });
  await userEvent.click(opener);
  expect(screen.getByLabelText("Password")).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(opener).toHaveFocus();
});

it("returns to the underlying dialog if the initiating control disappears during wallet setup", async () => {
  function WalletStep() {
    const [step, setStep] = useState<"start" | "connect" | "done">("start");
    return <><Modal open title="Review" onClose={() => {}}>
      {step === "done" ? <button key="next">Next step</button> : <button key="get" onClick={() => setStep("connect")}>Get wallet</button>}
    </Modal>
    <Modal open={step === "connect"} title="Wallet" onClose={() => setStep("done")}>
      <button>Choose wallet</button>
    </Modal></>;
  }
  render(<WalletStep />);
  await userEvent.click(screen.getByRole("button", { name: "Get wallet" }));
  const wallet = screen.getByRole("dialog", { name: "Wallet" });
  expect(wallet.contains(document.activeElement)).toBe(true);
  await userEvent.keyboard("{Escape}");
  const review = screen.getByRole("dialog", { name: "Review" });
  expect(within(review).getByRole("button", { name: "Next step" })).toBeVisible();
  expect(review.contains(document.activeElement)).toBe(true);
});

it("leaves focus on the next screen when finishing a dialog opens that screen", async () => {
  function Flow() {
    const [step, setStep] = useState<"start" | "wallet" | "market">("start");
    return <><button onClick={() => setStep("wallet")}>Connect</button>
      <Modal open={step === "wallet"} title="Wallet" onClose={() => setStep("start")}>
        <button onClick={() => setStep("market")}>Continue to market</button>
      </Modal>
      {step === "market" && <input autoFocus aria-label="Trade amount" />}
    </>;
  }
  render(<Flow />);
  await userEvent.click(screen.getByRole("button", { name: "Connect" }));
  await userEvent.click(screen.getByRole("button", { name: "Continue to market" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("textbox", { name: "Trade amount" })).toHaveFocus();
});

it("moves focus off a disabled action before the browser delivers its delayed blur", async () => {
  function PendingWallet() {
    const [pending, setPending] = useState(false);
    return <Modal open title="Wallet" onClose={() => {}}>
      <button disabled={pending} onClick={() => setPending(true)}>Ask wallet</button>
    </Modal>;
  }
  render(<PendingWallet />);
  const action = screen.getByRole("button", { name: "Ask wallet" });
  await userEvent.click(action);
  expect(action).toBeDisabled();
  await waitFor(() => expect(screen.getByRole("dialog", { name: "Wallet" })).toHaveFocus());
});
