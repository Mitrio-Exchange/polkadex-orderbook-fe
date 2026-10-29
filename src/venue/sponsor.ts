// Sponsored registration (pallet spec §18.14 ruling 77): the funding wallet signs one authorisation
// and a sponsor registers the account and adds its trading key, within the scope it names, paying
// the fee and both deposits. The gateway takes it at POST /v1/sponsor/register from the next venue
// release (ruling 81), so nothing is sent unless VENUE_SPONSORED_REGISTRATION turns it on.
import type { Binding, RegisterInput } from "./codec";
import { VenueError } from "./errors";
import type { VenueRest } from "./rest";
import { signRegistration, type VenueKey } from "./signer";

// Engineering rule 14: the copy of the two refusals has one home, and the tests import it.
export const SPONSOR_OFF = "Sponsored registration is not offered here. Register from your wallet instead.";
export const SPONSOR_MISSING = "This venue does not sponsor registrations yet. Register from your wallet instead.";

// main is the funding wallet (walletKey), signing wrapped; expires_at is a block number, kept a few
// minutes ahead, since an unused authorisation stays valid until then for whoever holds it. The
// scope is the key's limits, null (the default) for none.
export const registerWithSponsor = async (
  deps: { rest: Pick<VenueRest, "sponsorRegister">; binding: Binding; enabled?: boolean },
  main: VenueKey,
  r: RegisterInput
): Promise<Record<string, unknown>> => {
  if (deps.enabled !== true) throw new VenueError({ kind: "config", message: SPONSOR_OFF });
  const body = await signRegistration(deps.binding, main, r);
  try {
    return await deps.rest.sponsorRegister(body);
  } catch (error) {
    // A gateway without the endpoint answers 404, no such endpoint.
    if (!(error instanceof VenueError) || error.status !== 404) throw error;
    throw new VenueError({ kind: "not_found", status: 404, endpoint: error.endpoint, message: SPONSOR_MISSING });
  }
};
