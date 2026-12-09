import {render, screen} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {RpcUnavailable} from "./RpcUnavailable";
import {LEGAL} from "@/lib/routes/legal";
it("keeps the terms reachable when neither RPC passes verification",()=>{
  render(<MemoryRouter initialEntries={[LEGAL.terms]}><RpcUnavailable /></MemoryRouter>);
  expect(screen.getByRole("heading",{name:/terms/i,level:1})).toBeVisible();
});
