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
