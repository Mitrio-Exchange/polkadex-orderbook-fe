import { afterEach, describe, expect, it } from "vitest";
import { defaultConfig, features, resetRuntimeConfig, setRuntimeConfig } from "../config";
import { enabledFeatures } from "./isFeatureDisabled";
import PROVIDER from "../providers/user/connectWalletProvider/index.tsx?raw";
import ADD_PROXY from "../hooks/useAddProxyAccount.ts?raw";

describe("the feature switches", () => {
  afterEach(() => resetRuntimeConfig());

  it("follow DISABLED_FEATURES as configured after this module loaded", () => {
    setRuntimeConfig({ DISABLED_FEATURES: "googleDriveStore" });
    expect(enabledFeatures).not.toHaveProperty("googleDriveStore");
    expect(enabledFeatures.payWithAnotherFee).toBe(true);
  });

  it("keep the default list when nothing is configured", () => {
    expect(features).not.toContain("googleDriveStore");
    expect(defaultConfig).not.toHaveProperty("googleApiKey");
    expect(defaultConfig).not.toHaveProperty("googleClientId");
    expect(enabledFeatures.payWithAnotherFee).toBe(false);
  });

  it("are read where they are used, never copied out at import", () => {
    for (const source of [PROVIDER, ADD_PROXY]) expect(source).not.toMatch(/=\s*enabledFeatures\s*;/);
  });
});
