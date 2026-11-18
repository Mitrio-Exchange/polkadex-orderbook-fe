// The venue chain writes each block's inherents as bare extrinsics in the version 5 format: the
// version byte 0x05, then the call, which is the unsigned version 4 layout under another byte.
// @polkadot/types 11 refuses every version but 4, so it read no block of this chain, and every
// transaction the app sent lost its events, which polkadot.js reads from the block: a failed call
// looked like a success, and no receipt could be found. The chain's types take that one form as
// an unsigned version 4 extrinsic; any other unknown version is refused as before.
import { GenericExtrinsicV4 } from "@polkadot/types";
import type { Registry } from "@polkadot/types/types";

const BARE_V5 = 5;

export class BareExtrinsicV5 extends GenericExtrinsicV4 {
  constructor(registry: Registry, value?: Uint8Array, { isSigned = false, version = 0 }: { isSigned?: boolean; version?: number } = {}) {
    if (isSigned || version !== BARE_V5) {
      throw new Error(`Unsupported ${isSigned ? "" : "un"}signed extrinsic version ${version & 0x7f}`);
    }
    super(registry, value, { isSigned: false });
  }
}

/** The registry types of every connection to the venue chain. */
export const CHAIN_TYPES = { ExtrinsicUnknown: BareExtrinsicV5 };
