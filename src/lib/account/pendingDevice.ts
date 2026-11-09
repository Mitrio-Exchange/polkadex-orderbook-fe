import { encodeRegistration, ss58 } from "@/venue/codec";
import type { DeviceApproval } from "@orderbook/core/utils/orderbookService/venue/deviceRegistration";
import { VenueError } from "@/venue/errors";
import { parseSetupTransaction, type SetupTransaction } from "@orderbook/core/utils/orderbookService/venue/setupReceipt";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";

// Only public data. The key stays in the existing local key store, never in this record.
export type PendingDevice = { version?: 2; proxy: string; approval: DeviceApproval; transaction?: SetupTransaction };
export const pendingDeviceStore = (network: string, venue: string | number, main: string, storage: Storage = localStorage) => {
  const key = `device-setup:${network}:${venue}:${ss58(main)}`;
  return {
    read: (): PendingDevice | null => {
      const raw = storage.getItem(key);
      if (!raw) return null;
      try {
        const value = JSON.parse(raw) as PendingDevice;
        if (value.version !== undefined && value.version !== 2) throw new Error("invalid");
        if (!["sponsored", "direct"].includes(value.approval.mode) || value.approval.scope.markets.length !== 1) throw new Error("invalid");
        encodeRegistration({ main, proxy: value.proxy, scope: value.approval.scope, expires_at: 0 });
        return { ...(value.version === 2 ? { version: 2 as const } : {}), proxy: value.proxy,
          approval: { scope: value.approval.scope, mode: value.approval.mode, checkOnly: true },
          ...(value.transaction !== undefined ? { transaction: parseSetupTransaction(value.transaction) } : {}) };
      } catch {
        throw new VenueError({ kind: "config", message: "The saved device setup could not be read. Check linked devices before starting again." });
      }
    },
    write: (value: PendingDevice) => {
      try {
        const encoded = JSON.stringify({ ...(value.version === 2 ? { version: 2 } : {}), proxy: value.proxy, approval: value.approval,
          ...(value.transaction !== undefined ? { transaction: parseSetupTransaction(value.transaction) } : {}) });
        storage.setItem(key, encoded);
        if (storage.getItem(key) !== encoded) throw new Error("storage");
      } catch { throw new VenueError({ kind: "network", reason: "setup_storage", message: T.storage }); }
    },
    clear: () => {
      storage.removeItem(key);
      if (storage.getItem(key) !== null) throw new VenueError({ kind: "network", reason: "setup_storage", message: T.storage });
    },
    lock: async <R>(action: () => Promise<R>): Promise<R> => {
      if (!globalThis.navigator?.locks) throw new VenueError({ kind: "invalid", reason: "setup_no_locks", message: T.noLocks });
      return navigator.locks.request(key, { mode: "exclusive", ifAvailable: true }, (lock) => {
        if (!lock) throw new VenueError({ kind: "network", reason: "setup_other_tab", message: T.otherTab });
        return action();
      });
    },
  };
};
