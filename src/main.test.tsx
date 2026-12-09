import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

const live = vi.hoisted(() => vi.fn());
const prepare = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({prepareVenueRpc:prepare}));
const reporting = vi.hoisted(() => vi.fn());
vi.mock("./lib/sentry", () => ({ initSentry: reporting }));
vi.mock("react-dom/client", async importOriginal => {
  const actual = await importOriginal<typeof import("react-dom/client")>();
  // Only intercept the root requested by the entry module.
  return { ...actual, default: { ...actual.default, createRoot: (node: Element) =>
    node.id === "root" ? { render: (ui: ReactElement) => render(ui) } : actual.createRoot(node) } };
});
vi.mock("./providers/Providers", () => {
  live("providers");
  return { Providers: ({ children }: { children: ReactNode }) => <>{children}</> };
});
vi.mock("./App", () => {
  live("app");
  return { App: () => <p>Live exchange</p> };
});

it("boots a demo deep link without even importing the live wallet and exchange modules", async () => {
  vi.stubEnv("VITE_VENUE_FALLBACK_RPC_URL","wss://second.invalid");
  history.replaceState(null, "", "/demo");
  const root = document.createElement("div");
  root.id = "root";
  document.body.appendChild(root);
  try {
    await import("./main");
    expect(live).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
    expect(reporting).not.toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "Practice market" })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: "Leave demo" }));
    expect(await screen.findByText("Live exchange")).toBeVisible();
    expect(reporting).toHaveBeenCalledTimes(1);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(prepare.mock.invocationCallOrder[0]).toBeLessThan(live.mock.invocationCallOrder[0]);
  } finally {
    vi.unstubAllEnvs();
    root.remove();
    history.replaceState(null, "", "/");
  }
});

it("keeps both rejected RPCs away from the wallet and offers direct recovery",async()=>{
  vi.resetModules();
  live.mockClear();
  prepare.mockResolvedValueOnce(false);
  vi.stubEnv("VITE_VENUE_FALLBACK_RPC_URL","wss://second.invalid");
  history.replaceState(null,"","/markets");
  const root=document.createElement("div");
  root.id="root"; document.body.appendChild(root);
  try {
    await import("./main");
    expect(await screen.findByRole("link",{name:"Take coins out directly"})).toHaveAttribute("href","/exit");
    expect(screen.getByRole("alert")).toHaveTextContent(/could not check/);
    expect(live).not.toHaveBeenCalled();
  } finally {root.remove(); vi.unstubAllEnvs(); history.replaceState(null,"","/");}
});
