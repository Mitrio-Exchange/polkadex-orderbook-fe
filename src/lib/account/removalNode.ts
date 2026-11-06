import { VenueError } from "@/venue/errors";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { recoveryNodeUrl } from "@/lib/network/recoveryNodeUrl";

// Explicit, ephemeral input. A saved request file cannot select an endpoint.
export const removalNodeUrl = (input: string): string => {
  try { return recoveryNodeUrl(input); }
  catch { throw new VenueError({ kind: "invalid", message: T.nodeUrl }); }
};
