// Sponsored registration (pallet spec §18.14 ruling 77): the funding wallet signs one authorisation
// and a sponsor registers the account and adds its trading key, within the scope it names, paying
// the fee and both deposits. The gateway takes it at POST /v1/sponsor/register from the next venue
// release (ruling 81), so nothing is sent unless VENUE_SPONSORED_REGISTRATION turns it on.
import type { Binding, RegisterInput } from "./codec";
import { VenueError } from "./errors";
import type { VenueRest } from "./rest";
import { checkedChallenge } from "./session";
import { signRegistration, type VenueKey } from "./signer";

// Engineering rule 14: the copy of the refusals has one home, and the tests import it.
export const SPONSOR_OFF = "Sponsored registration is not offered here. Register from your wallet instead.";
export const SPONSOR_MISSING = "This venue does not sponsor registrations yet. Register from your wallet instead.";

// Ruling 81: the endpoint's refusals by name; a name not here keeps the gateway's own sentence.
export const SPONSOR_REFUSALS = {
  bad_request: "The sponsor could not read this registration. Register from your wallet instead.",
  bad_signature: "Your wallet's signature does not match this registration. Sign it again.",
  expired: "This registration expired before the sponsor could send it. Sign it again.",
  expiry_too_far: "This registration stays valid longer than the sponsor allows. Sign one that expires sooner.",
  below_sponsor_minimum: "Your wallet holds less than the sponsor requires. Add funds to it, or register from your wallet.",
  proxy_registered: "This trading key is registered already.",
  authorisation_used: "This registration was used already. Sign a new one.",
  too_many_keys: "This account already has as many trading keys as it may have. Remove one, then try again.",
  rate_limited: "Too many registrations from here for now. Try again later.",
  sponsor_unavailable: "The sponsor cannot register anyone right now. Try again later, or register from your wallet.",
} as const;

const wordsFor = (reason: string | null): string | undefined =>
  reason !== null && Object.prototype.hasOwnProperty.call(SPONSOR_REFUSALS, reason)
    ? SPONSOR_REFUSALS[reason as keyof typeof SPONSOR_REFUSALS]
    : undefined;

// A 404 is a venue that offers no sponsorship, endpoint or not; a refusal the contract names gets its
// words, keeping its kind, status and name; anything else passes on as it is.
const worded = (error: unknown): unknown => {
  if (!(error instanceof VenueError)) return error;
  const missing = error.status === 404;
  const message = missing ? SPONSOR_MISSING : wordsFor(error.reason);
  if (message === undefined) return error;
  const { status, endpoint, cap, reason } = error;
  return new VenueError({ kind: missing ? "not_found" : error.kind, status, endpoint, cap, reason, message });
};

// main is the funding wallet (walletKey), signing wrapped; expires_at is a block number, kept a few
// minutes ahead, since an unused authorisation stays valid until then for whoever holds it. The
// scope is the key's limits, null (the default) for none.
export const registerWithSponsor = async (
  deps: { rest: Pick<VenueRest, "sponsorRegister" | "challenge">; binding: Binding; enabled?: boolean },
  main: VenueKey,
  r: RegisterInput
): Promise<Record<string, unknown>> => {
  if (deps.enabled !== true) throw new VenueError({ kind: "config", message: SPONSOR_OFF });
  await checkedChallenge(deps.rest, deps.binding, r.proxy);
  const body = await signRegistration(deps.binding, main, r);
  try {
    return await deps.rest.sponsorRegister(body);
  } catch (error) {
    throw worded(error);
  }
};
