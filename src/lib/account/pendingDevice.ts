import { MAX_SCOPE_MARKETS } from "./deviceScope";
import { encodeRegistration, ss58 } from "@/venue/codec";
import type { DeviceApproval } from "@orderbook/core/utils/orderbookService/venue/deviceRegistration";
import { VenueError } from "@/venue/errors";
import { parseSetupTransaction, type SetupTransaction } from "@orderbook/core/utils/orderbookService/venue/setupReceipt";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";

// Only public data. The key stays in the existing local key store, never in this record.
export type PendingDevice = { version?: 2; proxy: string; approval: DeviceApproval; transaction?: SetupTransaction };
export const pendingDeviceStore = (network: string, venue: string | number, main: string, storage?: Storage) => {
  const key = `device-setup:${network}:${venue}:${ss58(main)}`;
  return {
    read: (): PendingDevice | null => {
      try {
        const raw = (storage ?? localStorage).getItem(key);
        if (raw === null) return null;
        const value = JSON.parse(raw) as PendingDevice;
        if (value.version !== undefined && value.version !== 2) throw new Error("invalid");
        if (!["sponsored", "direct"].includes(value.approval.mode)) throw new Error("invalid");
        const { markets, max_order_notional: perTrade, daily_notional: total, expires_at: expiry } = value.approval.scope;
        // A review can cover several markets. Keep their exact order for the receipt check.
        if (!Array.isArray(markets) || markets.length === 0 || markets.length > MAX_SCOPE_MARKETS ||
            new Set(markets).size !== markets.length || new Set(markets.map(id => id.split("_")[1])).size !== 1 ||
            typeof perTrade !== "string" || typeof total !== "string" || !expiry) throw new Error("invalid");
        encodeRegistration({ main, proxy: value.proxy, scope: value.approval.scope, expires_at: 0 });
        if (BigInt(perTrade) <= 0n || BigInt(total) < BigInt(perTrade)) throw new Error("invalid");
        return { ...(value.version === 2 ? { version: 2 as const } : {}), proxy: value.proxy,
          approval: { scope: value.approval.scope, mode: value.approval.mode, checkOnly: true },
          ...(value.transaction !== undefined ? { transaction: parseSetupTransaction(value.transaction) } : {}) };
      } catch {
        throw new VenueError({ kind: "config", reason: "setup_unreadable", message: T.savedUnreadable });
      }
    },
    write: (value: PendingDevice) => {
      try {
        const encoded = JSON.stringify({ ...(value.version === 2 ? { version: 2 } : {}), proxy: value.proxy, approval: value.approval,
          ...(value.transaction !== undefined ? { transaction: parseSetupTransaction(value.transaction) } : {}) });
        const target = storage ?? localStorage;
        target.setItem(key, encoded);
        if (target.getItem(key) !== encoded) throw new Error("storage");
      } catch { throw new VenueError({ kind: "network", reason: "setup_storage", message: T.storage }); }
    },
    clear: () => {
      const target = storage ?? localStorage;
      target.removeItem(key);
      if (target.getItem(key) !== null) throw new VenueError({ kind: "network", reason: "setup_storage", message: T.storage });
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
