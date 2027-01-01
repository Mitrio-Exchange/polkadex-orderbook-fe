import { FAUCET } from "@/copy/faucet";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { MemoryRouter } from "react-router-dom";
import { CHAIN } from "@/config/brand";
import { WALLET } from "@/lib/routes/wallet";
import { Faucet } from "./Faucet";

const mode = vi.hoisted(() => ({ enabled: true }));
vi.mock("@/lib/faucet/api", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/faucet/api")>(),
  faucetEnabled: () => mode.enabled,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: {} }) }));

it("says test coins have no value and asks the visitor to choose a coin", () => {
  mode.enabled = true;
  render(<MemoryRouter><Faucet /></MemoryRouter>);
  expect(screen.getByText("These coins have no value. Use them only on test networks.")).toBeVisible();
  expect(screen.getByRole("option", { name: "Choose a coin" })).toBeInTheDocument();
});

it("offers a route check when test coins are unavailable", () => {
  mode.enabled = false;
  render(<MemoryRouter><Faucet /></MemoryRouter>);
  expect(screen.getByText(`Test coins only work on test networks. Check the bridge for routes to ${CHAIN.name}.`)).toBeVisible();
  expect(screen.getByRole("link", { name: "Check bridge routes" })).toHaveAttribute("href", WALLET.bridge);
});

describe("test coin outcomes", () => {
  const address = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
  const registered = { success: true, address, created: true };
  const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const send = vi.fn<typeof fetch>();
  beforeEach(() => {
    mode.enabled = true;
    localStorage.removeItem("mm.faucet.network");
    vi.clearAllMocks();
    vi.stubGlobal("fetch", send.mockReset());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem("mm.faucet.network");
  });

  async function request(sepolia = false) {
    const user = userEvent.setup();
    render(<MemoryRouter><Faucet /></MemoryRouter>);
    const [network, token] = screen.getAllByRole("combobox");
    if (sepolia) await user.selectOptions(network, "sepolia");
    await user.selectOptions(token, "USDC");
    await user.type(screen.getByRole("textbox"), sepolia ? "0x" + "a".repeat(40) : address);
    await user.click(screen.getByRole("button", { name: /request (tokens|coins|test coins)/i }));
    return user;
  }

  it.each([
    [200, "Sent", "3 USDC"],
    [400, "Refused", FAUCET.refused],
    [429, "Limit hit", FAUCET.limit],
    [503, "Check wallet", FAUCET.unknown],
  ] as const)("pairs the compact result with one detailed announcement for %s", async (status, cue, detail) => {
    send.mockResolvedValueOnce(response(status === 200
      ? { success: true, token: "USDC", amount: "3" } : { success: false }, status));
    const user = await request(true);
    const summary = screen.getByText(cue, { exact: true });
    expect(summary).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole(status === 200 ? "status" : "alert")).toHaveTextContent(detail);
    expect(screen.getByRole("button", { name: FAUCET.request })).toHaveFocus();
    await user.clear(screen.getByRole("textbox"));
    expect(summary).not.toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("distinguishes setup failure from a send and drops the cue while requesting again", async () => {
    let finish!: (reply: Response) => void;
    send.mockResolvedValueOnce(response({ success: true, address: "other" }))
      .mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
    const user = await request();
    expect(screen.getByText("Setup failed")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(FAUCET.registration);
    await user.keyboard("{Enter}");
    expect(screen.queryByText("Setup failed")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(FAUCET.requesting);
    finish(response({ success: false }, 400));
    expect(await screen.findByText("Setup failed")).toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("stops before the coin request when registration was refused", async () => {
    send.mockResolvedValueOnce(response({ success: false, error: "internal detail" }));
    await request();
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(/set up this address/i);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each([false, true])("does not claim coins were sent on a negative reply, Sepolia: %s", async sepolia => {
    if (!sepolia) send.mockResolvedValueOnce(response(registered));
    send.mockResolvedValueOnce(response({ success: false, amount: "99", error: "internal detail" }));
    await request(sepolia);
    expect(send).toHaveBeenCalledTimes(sepolia ? 1 : 2);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/check|try/i);
    expect(document.body).not.toHaveTextContent(/internal detail|99 USDC|tokens sent|sent to Sepolia/i);
  });

  it.each(["another address", "", null, 17])("keeps a contradictory local coin destination unknown (%j)", async destination => {
    send.mockResolvedValueOnce(response(registered)).mockResolvedValueOnce(response({
      success: true, amount: "99", asset: "USDC", address: destination,
    }));
    await request();
    expect(send).toHaveBeenCalledTimes(2);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(FAUCET.unknown);
    expect(toast.error).toHaveBeenCalledWith(FAUCET.unknown);
    expect(document.body).not.toHaveTextContent(/99 USDC|another address/);
  });

  it("leaves a lost coin reply unknown and asks the user to check before retrying", async () => {
    send.mockResolvedValueOnce(response(registered)).mockRejectedValueOnce(new TypeError("raw transport detail"));
    await request();
    expect(send).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toHaveTextContent(/check.*(wallet|balance)/i);
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot tell|could not confirm|do not know/i);
    expect(JSON.stringify(vi.mocked(toast.error).mock.calls)).not.toContain("raw transport detail");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("gives a wait remedy for a rate limit and clears it on a changed address", async () => {
    send.mockResolvedValueOnce(response(registered)).mockResolvedValueOnce(response({ error: "upstream detail" }, 429));
    const user = await request();
    expect(screen.getByRole("alert")).toHaveTextContent(/wait|later/i);
    expect(document.body).not.toHaveTextContent("upstream detail");
    await user.clear(screen.getByRole("textbox"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("retires a confirmed result when another coin is chosen", async () => {
    send.mockResolvedValueOnce(response(registered)).mockResolvedValueOnce(response({
      success: true, amount: "7", asset: "USDC", remainingToday: 1, dailyLimit: 2, usedToday: 1,
    }));
    const user = await request();
    expect(screen.getByText(/7 USDC/)).toBeVisible();
    await user.selectOptions(screen.getAllByRole("combobox")[1], "USDT");
    expect(screen.queryByText(/7 USDC/)).toBeNull();
  });

  it("keeps the chosen destination fixed during registration and the request", async () => {
    let finish!: (r: Response) => void;
    send.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(response({ success: true, asset: "USDC", amount: "7" }));
    await request();
    for (const field of [...screen.getAllByRole("combobox"), screen.getByRole("textbox")]) {
      expect(field).toBeDisabled();
    }
    finish(response(registered));
    expect(await screen.findByText(/7 USDC/)).toBeVisible();
    expect.soft(screen.getByRole("link", { name: FAUCET.addToTrade })).toHaveClass("text-text", "underline", "trade-focus");
    expect(screen.getByRole("textbox")).toBeEnabled();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("shows an unknown outcome for a gateway error after a request", async () => {
    send.mockResolvedValueOnce(response({ error: "proxy trace" }, 502));
    await request(true);
    expect(screen.getByRole("alert")).toHaveTextContent(/check.*wallet/i);
    expect(screen.getByRole("alert")).not.toHaveTextContent(/failed|proxy trace/i);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("offers a correction for a rejected test coin request", async () => {
    send.mockResolvedValueOnce(response({ error: "wire detail" }, 400));
    await request(true);
    expect(screen.getByRole("alert")).toHaveTextContent(/check.*address/i);
    expect(screen.getByRole("alert")).not.toHaveTextContent(/wire detail/i);
  });

  it("never starts the drip after leaving during registration", async () => {
    let finish!: (r: Response) => void;
    send.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
    await request();
    cleanup();
    await act(async () => { finish(response(registered)); });
    expect(send).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("stops a mismatch between the registered and requested wallet", async () => {
    send.mockResolvedValueOnce(response({ ...registered, address: "another address" }));
    await request();
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(/set up this address/i);
  });

  it("treats an explicit refusal on a created reply as a refusal", async () => {
    send.mockResolvedValueOnce(response({ success: false }, 201));
    await request(true);
    expect(screen.getByRole("alert")).toHaveTextContent(/check.*address/i);
  });

  it.each([
    ["https://sepolia.etherscan.io/tx/0xab", 1], ["javascript:alert(1)", 0], ["javascript:open('https://example.com')", 0], ["http://example.com/tx", 0], ["//example.com", 0], ["", 0], [7, 0],
  ])("links the faucet's record only at an https address: %s", async (explorerUrl, links) => {
    send.mockResolvedValueOnce(response({ success: true, token: "USDC", amount: "12", address: "0x" + "A".repeat(40), explorerUrl }));
    await request(true);
    expect(screen.getByText(/12 USDC/)).toBeVisible();
    expect(screen.queryAllByRole("link", { name: FAUCET.details })).toHaveLength(links);
    if (links) {
      for (const name of [FAUCET.details, FAUCET.bridgeTo(CHAIN.name)]) {
        expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "trade-focus");
      }
    }
  });

  it("reports a confirmed Sepolia send and clears it on network change", async () => {
    send.mockResolvedValueOnce(response({ success: true, token: "USDC", amount: "12", address: "0x" + "A".repeat(40) }));
    const user = await request(true);
    expect(screen.getByText(/12 USDC/)).toBeVisible();
    expect(send).toHaveBeenCalledTimes(1);
    await user.selectOptions(screen.getAllByRole("combobox")[0], "polkadex");
    expect(screen.queryByText(/12 USDC/)).toBeNull();
  });

  it("shows the full selection next to each native field and clears obsolete values on network change", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Faucet /></MemoryRouter>);
    const network = screen.getByRole("combobox", { name: FAUCET.network });
    const coin = screen.getByRole("combobox", { name: FAUCET.coin });
    const recipient = screen.getByRole("textbox");
    const current = (field: HTMLElement, label: string) => {
      const value = field.parentElement!.querySelector('span[aria-hidden="true"]');
      expect.soft(value?.textContent).toBe(label);
      expect(field.querySelector("option:checked")?.textContent).toBe(label);
    };
    current(network, FAUCET.localName(CHAIN.name));
    current(coin, FAUCET.chooseCoin);
    await user.selectOptions(coin, "WSTETH");
    current(coin, "WSTETH - Wrapped Liquid Staked ETH 2.0");
    await user.type(recipient, address);
    await user.selectOptions(network, "sepolia");
    current(network, FAUCET.sepoliaName);
    current(coin, FAUCET.chooseCoin);
    expect(coin).toHaveValue("");
    expect(recipient).toHaveValue("");
    expect(network).toHaveAccessibleDescription(FAUCET.sepoliaPurpose);
    await user.selectOptions(coin, "USDC");
    current(coin, "USDC - USD Coin");
    expect(coin).toHaveAccessibleName(FAUCET.coin);
    expect(network).toHaveAccessibleName(FAUCET.network);
    await user.type(recipient, "0x" + "b".repeat(40));
    await user.selectOptions(network, "polkadex");
    current(network, FAUCET.localName(CHAIN.name));
    current(coin, FAUCET.chooseCoin);
    expect(recipient).toHaveValue("");
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the restored network and pending selection visible through a refusal and correction", async () => {
    localStorage.setItem("mm.faucet.network", "sepolia");
    let finish!: (reply: Response) => void;
    send.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
    const user = userEvent.setup();
    render(<MemoryRouter><Faucet /></MemoryRouter>);
    const [network, coin] = screen.getAllByRole("combobox");
    expect(network).toHaveValue("sepolia");
    await user.selectOptions(coin, "USDC");
    await user.type(screen.getByRole("textbox"), "0x" + "a".repeat(40));
    await user.click(screen.getByRole("button", { name: FAUCET.request }));
    for (const field of [network, coin]) {
      expect(field).toBeDisabled();
      expect.soft(field.parentElement!.querySelector('span[aria-hidden="true"]')?.textContent)
        .toBe(field.querySelector("option:checked")!.textContent);
    }
    finish(response({ success: false }, 400));
    await screen.findByRole("alert");
    expect(network).toBeEnabled();
    await user.selectOptions(coin, "USDT");
    expect.soft(coin.parentElement!.querySelector('span[aria-hidden="true"]')?.textContent).toBe("USDT - Tether USD");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("describes the selected network separately from the field name", async () => {
    render(<MemoryRouter><Faucet /></MemoryRouter>);
    const [network] = screen.getAllByRole("combobox");
    expect(network).toHaveAccessibleName("Network");
    expect(network).toHaveAccessibleDescription(/funds|balance/i);
    await userEvent.selectOptions(network, "sepolia");
    expect(network).toHaveAccessibleDescription(/Ethereum wallet/i);
  });

  it("reviews only clipped destinations and follows edits, resizing and network resets", async () => {
    const user = userEvent.setup();
    let measure = () => {};
    const disconnect = vi.fn();
    const observe = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      constructor(update: () => void) { measure = update; }
      observe = observe;
      disconnect = disconnect;
    });
    const app = render(<MemoryRouter><Faucet /></MemoryRouter>);
    const network = screen.getByRole("combobox", { name: FAUCET.network });
    const coin = screen.getByRole("combobox", { name: FAUCET.coin });
    const field = screen.getByRole("textbox");
    const preview = () => app.container.querySelector("[data-full-address]");
    const destination = "0x" + "aB1c".repeat(10);
    let width = 200;
    Object.defineProperties(field, {
      clientWidth: { get: () => width }, scrollWidth: { get: () => 400 },
    });
    expect(preview()).toBeNull();
    await user.selectOptions(network, "sepolia");
    await user.selectOptions(coin, "USDC");
    await user.click(field);
    await user.paste(" " + destination + " ");
    // Compare as booleans to keep destinations out of failure messages.
    expect(preview()?.textContent === destination).toBe(true);
    expect(preview()?.parentElement).toHaveAttribute("aria-hidden", "true");
    expect(preview()?.parentElement?.textContent?.includes("Full address")).toBe(true);
    expect(field).toHaveFocus();
    expect(observe).toHaveBeenCalledWith(field);
    width = 400;
    act(measure);
    expect(preview()).toBeNull();
    width = 250;
    act(measure);
    expect(preview()?.textContent === destination).toBe(true);
    await user.clear(field);
    expect(preview()).toBeNull();
    await user.paste(address);
    expect(preview()).toBeNull();
    expect(field).toHaveAccessibleDescription(FAUCET.wrongLocal(CHAIN.name));
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button")).toBeDisabled();
    await user.clear(field);
    await user.paste(destination);
    await user.tab();
    expect(screen.getByRole("button", { name: FAUCET.request })).toHaveFocus();
    expect(preview()?.textContent === destination).toBe(true);
    await user.selectOptions(network, "polkadex");
    expect(preview()).toBeNull();
    expect(field).toHaveValue("");
    await user.click(field);
    await user.paste(address);
    expect(preview()?.textContent === address).toBe(true);
    expect(send).not.toHaveBeenCalled();
    disconnect.mockClear();
    app.unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it("keeps the reviewed destination equal to the request through a refusal and correction", async () => {
    let finish!: (reply: Response) => void;
    send.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
    const user = userEvent.setup();
    const { container } = render(<MemoryRouter><Faucet /></MemoryRouter>);
    const [network, coin] = screen.getAllByRole("combobox");
    await user.selectOptions(network, "sepolia");
    await user.selectOptions(coin, "USDC");
    const field = screen.getByRole("textbox");
    Object.defineProperties(field, { clientWidth: { value: 200 }, scrollWidth: { value: 410 } });
    const preview = () => container.querySelector("[data-full-address]")?.textContent;
    const destination = "0x" + "F2e4".repeat(10);
    await user.click(field);
    await user.paste("  " + destination + " ");
    expect(preview() === destination).toBe(true);
    expect(send).not.toHaveBeenCalled();
    const action = screen.getByRole("button", { name: FAUCET.request });
    await user.click(action);
    expect(field).toBeDisabled();
    expect(preview() === destination).toBe(true);
    expect(JSON.parse(String(send.mock.calls[0][1]?.body)).address === destination).toBe(true);
    await user.click(action);
    finish(response({ success: false }, 400));
    await screen.findByRole("alert");
    expect(preview() === destination).toBe(true);
    await user.click(field);
    await user.keyboard("{Control>}a{/Control}");
    const changed = "0x" + "Aa10".repeat(10);
    await user.paste(changed);
    expect(preview() === changed).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(send.mock.calls.length).toBe(1);
  });

  it("links the wrong network remedy to the address until corrected", async () => {
    render(<MemoryRouter><Faucet /></MemoryRouter>);
    const addressField = screen.getByRole("textbox");
    expect(addressField).not.toHaveAttribute("aria-invalid", "true");
    await userEvent.type(addressField, "0x" + "a".repeat(40));
    expect(addressField).toHaveAttribute("aria-invalid", "true");
    expect(addressField).toHaveAccessibleDescription(/Sepolia/i);
    await userEvent.clear(addressField);
    await userEvent.type(addressField, address);
    expect(addressField).not.toHaveAttribute("aria-invalid", "true");
    expect(addressField).not.toHaveAccessibleDescription(/Sepolia/i);
    expect(send).not.toHaveBeenCalled();
  });

  it("announces the successful request with its amount", async () => {
    send.mockResolvedValueOnce(response(registered)).mockResolvedValueOnce(response({
      success: true, amount: "7", asset: "USDC",
    }));
    await request();
    expect(screen.getByRole("status")).toHaveTextContent(/7 USDC/);
  });

  it("announces a pending request and ignores repeated activation", async () => {
    let finish!: (reply: Response) => void;
    send.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
    const user = await request(true);
    const button = screen.getByRole("button", { name: /requesting/i });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent(/requesting/i);
    await user.click(button);
    expect(send).toHaveBeenCalledTimes(1);
    finish(response({ success: true, token: "USDC", amount: "3" }));
    expect(await screen.findByText(/3 USDC/)).toBeVisible();
    expect(button).not.toHaveAttribute("aria-busy", "true");
  });

  it("describes a failed request on the action that can be retried", async () => {
    send.mockResolvedValueOnce(response({}, 429));
    await request(true);
    expect(screen.getByRole("button", { name: /request/i })).toHaveAccessibleDescription(/wait|later/i);
  });

  it("uses the same coin wording from selection through the confirmed result", async () => {
    send.mockResolvedValueOnce(response(registered)).mockResolvedValueOnce(response({
      success: true, amount: "7", asset: "USDC", remainingToday: -1, dailyLimit: 5,
    }));
    const user = userEvent.setup();
    render(<MemoryRouter><Faucet /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Test coins" })).toBeVisible();
    const coin = screen.getByRole("combobox", { name: "Coin" });
    expect(screen.getByRole("button", { name: "Choose a coin" })).toBeEnabled();
    await user.selectOptions(coin, "USDC");
    await user.type(screen.getByRole("textbox"), address);
    await user.click(screen.getByRole("button", { name: "Request test coins" }));
    const result = screen.getByRole("status");
    expect(result).toHaveTextContent("7 USDC");
    expect(result).toHaveTextContent(CHAIN.name);
    expect(result).not.toHaveTextContent(/tomorrow|daily limit/i);
    expect(JSON.parse(String(send.mock.calls[1][1]?.body))).toEqual({ address, asset: "USDC" });
  });
});
