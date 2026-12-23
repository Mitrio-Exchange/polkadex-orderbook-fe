import userEvent from "@testing-library/user-event";
import { RpcUnavailable } from "@/components/common/RpcUnavailable";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Link, useLocation } from "react-router-dom";
import { AppRouter, HostingBoundary } from "./AppRouter";
import { HOSTING } from "@/copy/hosting";
import { LegalLinks } from "@/components/common/LegalLinks";
import { LEGAL_DOCS } from "@/config/legal";

vi.mock("@/core/utils/orderbookService/venue/exitRecovery", () => ({
  readExitGate: async () => ({ state: "unavailable", reason: "Offline" }),
}));

function Probe() {
  const location = useLocation();
  return <><output aria-label="route">{location.pathname}{location.search}</output><Link to="/wallet/activity?tab=orders&check=trade">History</Link></>;
}
afterEach(() => { history.replaceState(null, "", "/"); vi.unstubAllEnvs(); });

describe("the app router on a static host", () => {
  it("restores a deep link and query on remount without changing the document path", () => {
    history.replaceState(null, "", "/app/#/trading/PDEX-USDT?mode=advanced");
    const first = render(<AppRouter mode="ipfs"><Probe /></AppRouter>);
    expect(screen.getByLabelText("route")).toHaveTextContent("/trading/PDEX-USDT?mode=advanced");
    fireEvent.click(screen.getByRole("link", { name: "History" }));
    expect(location.pathname).toBe("/app/");
    expect(location.hash).toBe("#/wallet/activity?tab=orders&check=trade");
    first.unmount();
    render(<AppRouter mode="ipfs"><Probe /></AppRouter>);
    expect(screen.getByLabelText("route")).toHaveTextContent("/wallet/activity?tab=orders&check=trade");
  });
  it("keeps regular hosted URLs working", () => {
    history.replaceState(null, "", "/trading/PDEX-USDT");
    render(<AppRouter mode="production"><Probe /></AppRouter>);
    fireEvent.click(screen.getByRole("link", { name: "History" }));
    expect(location.pathname).toBe("/wallet/activity");
    expect(location.search).toBe("?tab=orders&check=trade");
    expect(location.hash).toBe("");
  });
  it("opens legal references on the static app, still in a separate tab", () => {
    vi.stubEnv("MODE", "ipfs");
    history.replaceState(null, "", "/app/#/markets");
    render(<LegalLinks />);
    const link = screen.getByRole("link", { name: LEGAL_DOCS.privacy.title });
    expect(link).toHaveAttribute("href", "#/privacy");
    expect(link).toHaveAttribute("target", "_blank");
    expect(new URL((link as HTMLAnchorElement).href).pathname).toBe("/app/");
  });
});

describe("wallet isolation before providers mount", () => {
  const mounted = vi.fn();
  function WalletTree() { useEffect(mounted, []); return <p>Wallet tree</p>; }
  it("allows the wallet tree on an isolated site", () => {
    render(<HostingBoundary pathname="/" mode="ipfs"><WalletTree /></HostingBoundary>);
    expect(screen.getByText("Wallet tree")).toBeVisible();
    expect(mounted).toHaveBeenCalled();
  });
  it.each(["/ipfs/bafyexample/", "/ipns/site.example/"])("never mounts wallet providers on %s", (pathname) => {
    mounted.mockClear();
    render(<HostingBoundary pathname={pathname} mode="ipfs"><WalletTree /></HostingBoundary>);
    expect(screen.getByRole("heading", { name: HOSTING.title })).toBeVisible();
    expect(screen.getByText(HOSTING.remedy)).toBeVisible();
    expect(mounted).not.toHaveBeenCalled();
    expect(screen.queryByText("Wallet tree")).not.toBeInTheDocument();
  });
  it.each(["ipfs", "production"])("never mounts wallet providers inside another page, in %s", (mode) => {
    mounted.mockClear();
    // A page that is not framed is its own parent.
    vi.spyOn(window, "parent", "get").mockReturnValue({} as Window);
    render(<HostingBoundary pathname="/" mode={mode}><WalletTree /></HostingBoundary>);
    vi.restoreAllMocks();
    expect(screen.getByRole("heading", { name: HOSTING.framedTitle })).toBeVisible();
    expect(screen.getByRole("link", { name: HOSTING.framedOpen })).toHaveAttribute("href", window.location.href);
    expect(screen.getByRole("link", { name: HOSTING.framedOpen })).toHaveAttribute("target", "_blank");
    expect(mounted).not.toHaveBeenCalled();
  });
});

it.each([
  ["production", "/demo"], ["ipfs", "/release/#/demo"],
])("opens practice without mounting the live tree in %s", async (mode, path) => {
  history.replaceState(null, "", path);
  render(<AppRouter mode={mode}><p>Live account</p></AppRouter>);
  expect(await screen.findByRole("heading", { name: "Practice market" })).toBeVisible();
  expect(screen.queryByText("Live account")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Leave demo" }));
  expect(await screen.findByText("Live account")).toBeVisible();
});

it.each([["production","/exit"],["ipfs","/nested/#/exit"]])("loads exit directly without mounting the live exchange in %s",async(mode,path)=>{
  history.replaceState(null,"",path);
  render(<AppRouter mode={mode}><p>Live exchange providers</p></AppRouter>);
  expect(await screen.findByRole("heading",{name:"Take coins out directly"}, {timeout:5000})).toBeVisible();
  expect(screen.queryByText("Live exchange providers")).toBeNull();
});

describe("mainnet spot eligibility", () => {
  it.each([
    ["production", "/trading/fixture?draft=keep"],
    ["ipfs", "/release/#/wallet/bridge"],
    ["ipfs", "/release/#/exit"],
  ])("requires confirmation on a direct mainnet visit to %s %s", (mode, path) => {
    vi.stubEnv("VITE_NETWORK", "mainnet");
    history.replaceState(null, "", path);
    const start = location.href;
    render(<AppRouter mode={mode}><p>Live wallet</p></AppRouter>);
    expect(screen.getByRole("heading", { name: "Who can use mainnet?" })).toBeVisible();
    expect(screen.queryByText("Live wallet")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Take coins out directly" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I cannot confirm" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot open/i);
    expect(screen.getByRole("link", { name: "Terms of use" })).toBeVisible();
    expect(location.href).toBe(start);
  });

  it("opens the requested live route after confirmation and checks again on a fresh load", () => {
    vi.stubEnv("VITE_NETWORK", "mainnet");
    history.replaceState(null, "", "/wallet?draft=keep");
    const open = () => render(<AppRouter mode="production"><Probe /></AppRouter>);
    const first = open();
    fireEvent.click(screen.getByRole("button", { name: "I meet these rules" }));
    expect(screen.getByLabelText("route")).toHaveTextContent("/wallet?draft=keep");
    fireEvent.click(screen.getByRole("link", { name: "History" }));
    expect(screen.getByLabelText("route")).toHaveTextContent("/wallet/activity");
    first.unmount();
    open();
    expect(screen.getByRole("heading", { name: "Who can use mainnet?" })).toBeVisible();
  });

  it.each([["/terms", "Terms of use"], ["/privacy", "Privacy"], ["/risks", "Trading risks"], ["/help", "Help"]])(
    "allows the public reference %s before opening the wallet", async (path, title) => {
      vi.stubEnv("VITE_NETWORK", "mainnet");
      history.replaceState(null, "", path);
      render(<AppRouter mode="production"><p>Live wallet</p></AppRouter>);
      expect(screen.queryByText("Checking the network.")).toBeNull();
      expect(await screen.findByRole("heading", { name: title, level: 1 })).toBeVisible();
      expect(screen.queryByText("Live wallet")).toBeNull();
    },
  );
});

it("keeps the mainnet answer across public Help navigation within the same loaded page", async () => {
  vi.stubEnv("VITE_NETWORK", "mainnet");
  history.replaceState(null, "", "/markets");
  render(<AppRouter mode="production"><Link to="/help">Read Help</Link></AppRouter>);
  fireEvent.click(screen.getByRole("button", { name: "I meet these rules" }));
  fireEvent.click(screen.getByRole("link", { name: "Read Help" }));
  fireEvent.click(screen.getByRole("link", { name: "Back to Home" }));
  expect(await screen.findByRole("link", { name: "Read Help" })).toBeVisible();
});

it("opens the static testnet risk reference without starting exchange providers", async () => {
  vi.stubEnv("VITE_NETWORK", "testnet");
  history.replaceState(null, "", "/release/#/risks");
  const mount = vi.fn();
  function Exchange() { useEffect(() => { mount(); }, []); return null; }
  render(<AppRouter mode="ipfs"><Exchange /></AppRouter>);
  expect(await screen.findByRole("heading", { name: "Trading risks" })).toBeVisible();
  expect(mount).not.toHaveBeenCalled();
});

it.each([
  ["production", "/trading/fixture", "Take coins out directly", "Take coins out directly"],
  ["ipfs", "/release/#/trading/fixture", "Get help", "Help"],
])("opens the %s recovery destination by keyboard after network verification fails", async (mode, path, link, title) => {
  history.replaceState(null, "", path);
  render(<AppRouter mode={mode}><RpcUnavailable /></AppRouter>);
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "Check both links again" })).toHaveFocus();
  await userEvent.tab();
  if (link === "Get help") await userEvent.tab();
  expect(screen.getByRole("link", { name: link })).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(await screen.findByRole("heading", { name: title, level: 1 }, { timeout: 5000 })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Check both links again" })).toBeNull();
});
