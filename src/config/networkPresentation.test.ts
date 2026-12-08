import { expect, it, vi } from "vitest";
import { CHAIN } from "./brand";
import { bridgeExecutionEnabled } from "./wagmi";

vi.mock("./activeNetwork", () => ({activeNetwork: {
  network: "mainnet", chainName: "Selected chain", bridgeSymbol: "TEST",
}}));
vi.mock("@web3modal/wagmi/react/config", () => ({defaultWagmiConfig: vi.fn()}));
vi.mock("./walletMetadata", async importOriginal => ({
  ...await importOriginal<typeof import("./walletMetadata")>(),
  bridgeProjectId: () => "public-fixture-id",
}));

it("the chain label and displayed token come from the selected profile", () => {
  expect(CHAIN.name).toBe("Selected chain");
  expect(CHAIN.nativeSymbol).toBe("TEST");
});
it("a configured project ID cannot initialize the testnet bridge wallet on mainnet", () => {
  expect(bridgeExecutionEnabled).toBe(false);
});
