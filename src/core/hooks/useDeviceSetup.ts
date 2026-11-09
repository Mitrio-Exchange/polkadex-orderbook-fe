import { useQuery } from "@tanstack/react-query";
import { venueService } from "../utils/orderbookService/venue/service";
import { venueConfig } from "@/config/venue";
import { pendingDeviceStore } from "@/lib/account/pendingDevice";
import type { DeviceRequest } from "../utils/orderbookService/venue/deviceRegistration";

export const estimateDeviceSetup = (request: DeviceRequest) => venueService().deviceSetup.estimate(request);
export const refreshDeviceSetupFacts = (main: string) => venueService().deviceSetup.info(main);

export const deviceSetupStore = (main: string) => {
  if (!venueConfig.ok) throw new Error("Check the network settings before setting up this device.");
  return pendingDeviceStore(venueConfig.config.genesisHash, venueConfig.config.venueId, main);
};

export const useDeviceSetup = (main: string) => useQuery({
  queryKey: ["venue", "deviceSetup", main],
  queryFn: async () => {
    const venue = venueService();
    const [facts, catalogue] = await Promise.all([venue.deviceSetup.info(main), venue.markets()]);
    const pending = deviceSetupStore(main).read();
    // A previous setup may name a pair that has since closed. Keep it visible for status checks.
    const prior = pending && catalogue.lookup.get(pending.approval.scope.markets[0])?.market;
    const markets = prior && !catalogue.markets.some((m) => m.id === prior.id) ? [...catalogue.markets, prior] : catalogue.markets;
    return { facts, markets, pending };
  },
  enabled: !!main,
  retry: false,
  refetchOnWindowFocus: false,
  staleTime: 0,
  gcTime: 0,
});
