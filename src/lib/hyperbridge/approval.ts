import type { Address, Chain, PublicClient, WalletClient } from "viem";
import { BridgeStopped } from "@/lib/bridge/stopped";
import FEE_TOKEN_MODULE from "./abis/ethSepoliaFeeTokenModule";

const READS = 3;
const BETWEEN_READS_MS = 2_000;

/**
 * Let the bridge contract take this amount of a coin, and no more.
 *
 * It asked for an unlimited amount before, which leaves the contract able to take every coin of that
 * kind the wallet ever holds. An earlier approval that is large enough is used as it is, so a wallet
 * that gave an unlimited one keeps it until the person takes it back.
 * One that is too small is cleared first: USDT on Ethereum refuses to go from one amount to another.
 */
export async function allowAmount({ publicClient, walletClient, chain, token, spender, owner, amount }: {
  publicClient: PublicClient; walletClient: WalletClient; chain: Chain;
  token: Address; spender: Address; owner: Address; amount: bigint;
}): Promise<void> {
  const unread = (cause: unknown) => { throw new BridgeStopped("unread", cause); };
  const allowed = () => (publicClient.readContract({
    address: token, abi: FEE_TOKEN_MODULE.ABI, functionName: "allowance", args: [owner, spender],
  }) as Promise<bigint>).catch(unread);
  const approve = async (value: bigint) => {
    const hash = await walletClient.writeContract({
      address: token, abi: FEE_TOKEN_MODULE.ABI, functionName: "approve", args: [spender, value], account: owner, chain,
    }).catch((cause) => { throw new BridgeStopped("wallet", cause); });
    const receipt = await publicClient.waitForTransactionReceipt({ hash })
      .catch((cause) => { throw new BridgeStopped("waiting", cause); });
    if (receipt.status !== "success") throw new BridgeStopped("approval");
  };

  const held = await allowed();
  if (held >= amount) return;
  if (held > 0n) await approve(0n);
  await approve(amount);

  // A wallet lets the person lower the amount. The node may also be a moment behind the receipt.
  for (let read = 1; await allowed() < amount; read += 1) {
    if (read === READS) throw new BridgeStopped("approval");
    await new Promise((resolve) => setTimeout(resolve, BETWEEN_READS_MS));
  }
}
