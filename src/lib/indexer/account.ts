// Accounts go to the indexer as 0x hex public keys (docs/INDEXER.md section 1): the gateway writes
// addresses with the generic prefix (42) and Polkadex renders them with its own (88), so a text
// match between two spellings of one account fails. Compare and send the 32 bytes.
import { u8aToHex } from "@polkadot/util";
import { base58Decode, checkAddressChecksum } from "@polkadot/util-crypto";

// The two spellings this app meets: the gateway's generic format and Polkadex's own.
export const ACCOUNT_PREFIXES: readonly number[] = [42, 88];

const HEX32 = /^0x[0-9a-fA-F]{64}$/;

export type AccountHex = { ok: true; hex: string } | { ok: false; problem: string };

// An SS58 address with prefix 42 or 88, or a 32-byte hex key, as lowercase 0x hex. Anything else is
// refused with a reason that does not echo the input: an address for another network is not this
// user's account here, and is not quietly re-read as one.
export const accountHex = (address: string): AccountHex => {
  const text = typeof address === "string" ? address.trim() : "";
  if (HEX32.test(text)) return { ok: true, hex: text.toLowerCase() };
  if (text === "" || text.startsWith("0x")) return { ok: false, problem: "not an account" };
  let decoded: Uint8Array;
  let valid: boolean;
  let prefix: number;
  let offset: number;
  let end: number;
  try {
    decoded = base58Decode(text);
    [valid, end, offset, prefix] = checkAddressChecksum(decoded);
  } catch {
    return { ok: false, problem: "not an account" };
  }
  if (!valid) return { ok: false, problem: "address checksum does not match" };
  if (!ACCOUNT_PREFIXES.includes(prefix)) return { ok: false, problem: `address format ${prefix} is not 42 or 88` };
  const key = decoded.subarray(offset, end);
  if (key.length !== 32) return { ok: false, problem: "not a 32-byte account" };
  return { ok: true, hex: u8aToHex(key) };
};

export const isHex32 = (value: unknown): value is string => typeof value === "string" && HEX32.test(value);
