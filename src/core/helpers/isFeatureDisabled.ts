import { Features, defaultConfig } from "../config";

// Read when asked, never at import: main.tsx sets the runtime config after every module has
// loaded, so a list taken at import was always the default one, whatever DISABLED_FEATURES said.
// Despite its name this answers whether the feature is ON, that is, not in DISABLED_FEATURES.
export const isFeatureDisabled = (v: Features) =>
  !defaultConfig.disabledFeatures?.includes(v);

export const enabledFeatures = {
  get googleDriveStore() {
    return isFeatureDisabled("googleDriveStore");
  },
  get payWithAnotherFee() {
    return isFeatureDisabled("payWithAnotherFee");
  },
};
