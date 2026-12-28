import { expect, it, vi } from "vitest";
import { BRIDGE_TOKENS } from "@/config/bridge";
import { transferTokens } from "./ethereumToSubstrate";

vi.mock("@hyperbridge/sdk", () => ({}));
vi.mock("viem", async importOriginal => ({
  ...await importOriginal<typeof import("viem")>(),
  createPublicClient: vi.fn(() => { throw Error("Unexpected client"); }),
}));

it.each(["1.0000009", "0", "-1", "1e-8"])("rejects invalid USDC units %s before creating clients", async amount => {
  const { createPublicClient } = await import("viem");
  await expect(transferTokens({
    amount, token: BRIDGE_TOKENS.usdc, walletClient: {} as never, shownFee: 0n,
    recipient: "fixture", address: "0x1234",
  })).rejects.toThrow();
  expect(createPublicClient).not.toHaveBeenCalled();
});
