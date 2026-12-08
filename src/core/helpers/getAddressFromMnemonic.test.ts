// @vitest-environment node
import { expect, it } from "vitest";
import { cryptoWaitReady, decodeAddress, encodeAddress } from "@polkadot/util-crypto";
import { activeNetwork } from "@/config/activeNetwork";
import { getAddressFromMnemonic } from "./getAddressFromMnemonic";

it("formats a derived wallet address using the selected profile", async () => {
  await cryptoWaitReady();
  const saved = activeNetwork.ss58;
  try {
    activeNetwork.ss58 = 42;
    const address = getAddressFromMnemonic("//Alice");
    expect(address).toBe(encodeAddress(decodeAddress(address), 42));
  } finally { activeNetwork.ss58 = saved; }
});
