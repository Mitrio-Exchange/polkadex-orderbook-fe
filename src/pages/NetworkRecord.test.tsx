import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { HISTORY } from "@/copy/history";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { transferRecordRoute } from "@/lib/routes/transferRecord";
import { NetworkRecord } from "./NetworkRecord";

it.each(["deposit", "withdrawal"])("makes the way back from an invalid %s link clear", kind => {
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[`/wallet/activity/record/invalid/0/VenueSettlement/${kind}/1/1-0`]}>
      <Routes><Route path={transferRecordRoute} element={<NetworkRecord />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>);
  const back = screen.getByRole("link", { name: HISTORY.backToTransfers });
  expect(back).toHaveAccessibleDescription(HISTORY.invalidRecordLink);
  expect(back).toHaveAttribute("href", historyLink(kind === "withdrawal" ? HISTORY_TAB.withdrawals : HISTORY_TAB.deposits));
  expect(back).toHaveClass("text-text", "underline", "trade-focus");
});
