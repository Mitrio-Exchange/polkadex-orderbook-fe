import { VenueError } from "@/venue/errors";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";

// Explicit, ephemeral input. A saved request file cannot select an endpoint.
export const removalNodeUrl = (input: string): string => {
  try {
    const text = input.trim();
    if (text.length > 2048 || !/^wss:\/\//i.test(text) || /[\s\\]/.test(text)) throw new Error();
    const url = new URL(text);
    if (url.protocol !== "wss:" || !url.hostname || url.username || url.password || url.hash) throw new Error();
    return url.href;
  } catch { throw new VenueError({ kind: "invalid", message: T.nodeUrl }); }
};
