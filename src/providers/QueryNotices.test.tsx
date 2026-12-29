import { render, screen, waitFor } from "@testing-library/react";
import { useQuery } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { PropsWithChildren } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ORDER_READINESS } from "@/copy/orderReadiness";
import { OrderReadinessStatus } from "@/components/trading/OrderReadinessStatus";
import { useOrderReadiness } from "@orderbook/core/hooks/useOrderReadiness";
import { UNLOCK } from "@/copy/unlock";
import { isLockedOut, setLockedOut } from "@/lib/account/lockedOut";
import { VenueError } from "@/venue/errors";
import { Providers } from "./Providers";

// Keep the shipping query cache, error handling and readiness hook. No wallet or network.
const { pass, check } = vi.hoisted(() => ({
  pass: ({ children }: PropsWithChildren) => children,
  check: vi.fn(),
}));
vi.mock("sonner", () => ({ Toaster: () => null, toast: { error: vi.fn() } }));
vi.mock("./NetworkAccounts", () => ({ NetworkAccounts: pass }));
vi.mock("@aksumite/react-providers", () => ({
  TransactionManagerProvider: pass, ExtensionsProvider: pass, ExtensionAccountsProvider: pass,
}));
vi.mock("@orderbook/core/providers", () => ({
  SessionProvider: pass, ProfileProvider: pass, SubscriptionProvider: pass, OrderbookServiceProvider: pass,
  NativeApiProvider: pass, SettingProvider: pass, ConnectWalletProvider: pass, WithdrawsProvider: pass,
}));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ orderReadiness: check }) }));

function Readiness() {
  const readiness = useOrderReadiness(true);
  return <OrderReadinessStatus readiness={readiness} />;
}

function OtherQuery() {
  useQuery({ queryKey: ["venue", "other"], queryFn: async () => { throw Error("Market unavailable"); }, retry: false });
  return null;
}

beforeEach(() => { vi.clearAllMocks(); setLockedOut(false); });

it("explains a failed background readiness check inline without claiming a trade was sent or refused", async () => {
  check.mockRejectedValue(new Error(ORDER_READINESS.notSent));
  render(<MemoryRouter><Providers><Readiness /></Providers></MemoryRouter>);
  expect(await screen.findByText(ORDER_READINESS.failed)).toBeVisible();
  expect(screen.getByRole("button", { name: ORDER_READINESS.retry })).toBeEnabled();
  expect(toast.error).not.toHaveBeenCalled();
});

it("keeps global feedback for other failed queries", async () => {
  render(<MemoryRouter><Providers><OtherQuery /></Providers></MemoryRouter>);
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Market unavailable", expect.anything()));
});

it("asks for a locked key in its own place, and shows no failure for it", async () => {
  function LockedQuery() {
    useQuery({ queryKey: ["venue", "locked"], queryFn: async () => { throw new VenueError({ kind: "locked", message: UNLOCK.read }); }, retry: false });
    return null;
  }
  render(<MemoryRouter><Providers><LockedQuery /></Providers></MemoryRouter>);
  await waitFor(() => expect(isLockedOut()).toBe(true));
  expect(toast.error).not.toHaveBeenCalled();
});

it("explains a failed market list read without exposing request details", async () => {
  function CatalogueQuery() {
    useQuery({
      queryKey: ["venue", "catalogue"],
      queryFn: async () => {
        throw new VenueError({ kind: "network", endpoint: "GET /v1/markets", message: "GET /v1/markets got no answer" });
      },
      retry: false,
    });
    return null;
  }
  render(<MemoryRouter><Providers><CatalogueQuery /></Providers></MemoryRouter>);
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
    "We could not load the list of markets.",
    { description: "Check your connection and retry the list." },
  ));
  expect(toast.error).toHaveBeenCalledTimes(1);
});
