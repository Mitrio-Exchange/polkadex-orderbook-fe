import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { TRANSFER_PROGRESS as T } from "@/copy/transferProgress";
import type { TransferOutcome } from "@/lib/wallet/transferProgress";
import { TransferResult } from "./TransferResult";

const show = (outcome: TransferOutcome) => render(<MemoryRouter>
  <TransferResult result={{ outcome, amount: "2", ticker: "Unit", context: null }} />
</MemoryRouter>);

it.each([
  ["a closure", { state: "refused", closed: true }, T.sendsClosed, T.refused],
  ["a refusal", { state: "refused" }, T.refused, T.sendsClosed],
] as const)("says %s in its own words", (_name, outcome, said, other) => {
  show(outcome);
  expect(screen.getByRole("status")).toHaveTextContent(said);
  expect(screen.queryByText(other)).not.toBeInTheDocument();
});
