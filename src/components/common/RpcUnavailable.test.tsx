import {render, screen} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {RpcUnavailable} from "./RpcUnavailable";
import {LEGAL} from "@/lib/routes/legal";
vi.mock("@orderbook/core/providers/user/profile", () => ({useProfile:vi.fn()}));
vi.mock("@orderbook/core/providers/public/settings", () => ({useSettingsProvider:vi.fn()}));
it("keeps the terms reachable when neither RPC passes verification",async()=>{
  render(<MemoryRouter initialEntries={[LEGAL.terms]}><RpcUnavailable /></MemoryRouter>);
  expect(await screen.findByRole("heading",{name:/terms/i,level:1})).toBeVisible();
});

it("keeps the risk disclosure reachable when neither RPC passes verification", async () => {
  render(<MemoryRouter initialEntries={["/risks"]}><RpcUnavailable /></MemoryRouter>);
  expect(await screen.findByRole("heading", { name: "Trading risks", level: 1 })).toBeVisible();
});

it("explains the reload and where to check after network access returns", () => {
  render(<MemoryRouter initialEntries={["/"]}><RpcUnavailable /></MemoryRouter>);
  const main = screen.getByRole("main");
  expect(main).toHaveTextContent(/reloads the page/i);
  expect(main).toHaveTextContent(/check.*Funds.*History.*before.*try/i);
  expect(screen.getByRole("button", { name: "Check both links again" })).toBeEnabled();
});

it("names the recovery landmark and describes the reload before activation", () => {
  render(<MemoryRouter><RpcUnavailable /></MemoryRouter>);
  const main = screen.getByRole("main");
  expect(main).toHaveAccessibleName("We could not check either link to the network.");
  expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
  expect(screen.getByRole("alert")).toHaveTextContent(/could not check/i);
  const retry = screen.getByRole("button", { name: "Check both links again" });
  expect(retry).toHaveAccessibleDescription(/reloads the page.*History/i);
});

it.each(["Take coins out directly", "Get help"])("gives %s a full touch target on startup failure", name => {
  render(<MemoryRouter><RpcUnavailable /></MemoryRouter>);
  const link = screen.getByRole("link", { name });
  expect(link.className).toMatch(/min-h-(11|\[44px\])/);
});
