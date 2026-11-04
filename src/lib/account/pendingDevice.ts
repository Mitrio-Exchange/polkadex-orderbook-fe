import { encodeRegistration, ss58 } from "@/venue/codec";
import type { DeviceApproval } from "@orderbook/core/utils/orderbookService/venue/deviceRegistration";
import { VenueError } from "@/venue/errors";

// Only public data. The key stays in the existing local key store, never in this record.
export type PendingDevice = { proxy: string; approval: DeviceApproval };
export const pendingDeviceStore = (network: string, venue: string | number, main: string, storage: Storage = localStorage) => {
  const key = `device-setup:${network}:${venue}:${ss58(main)}`;
  return {
    read: (): PendingDevice | null => {
      const raw = storage.getItem(key);
      if (!raw) return null;
      try {
        const value = JSON.parse(raw) as PendingDevice;
        if (!["sponsored", "direct"].includes(value.approval.mode) || value.approval.scope.markets.length !== 1) throw new Error("invalid");
        encodeRegistration({ main, proxy: value.proxy, scope: value.approval.scope, expires_at: 0 });
        return { proxy: value.proxy, approval: { scope: value.approval.scope, mode: value.approval.mode, checkOnly: true } };
      } catch {
        throw new VenueError({ kind: "config", message: "The saved device setup could not be read. Check linked devices before starting again." });
      }
    },
    write: (value: PendingDevice) => storage.setItem(key, JSON.stringify(value)),
    clear: () => storage.removeItem(key),
  };
};
