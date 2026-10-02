import { ApiPromise } from "@polkadot/api";
import { getNonce } from "@orderbook/core/helpers/getNonce";

type WithdrawPayload = {
  asset: string | "PDEX";
  amount: string;
};

/*
 * THE PAYLOAD IS RE-SERIALISED AND VERIFIED BY THE BACKEND, BYTE FOR BYTE.
 *
 * Rust side: `WithdrawPayloadCallByUser { asset_id, amount: String, timestamp:
 * i64, destination_network }` (polkadex-node primitives/orderbook/src/types.rs),
 * with plain serde. Two consequences, for BOTH branches below:
 *
 *   - `amount` must be a JSON STRING. The object returned here is also what is
 *     posted to the withdraw mutation, and serde rejects a number for a String
 *     field before any signature is looked at. MFE passed a number (the
 *     Transfer page's parsed amount, through an `as never` cast), so every
 *     trading -> funding transfer failed at parse time.
 *   - field ORDER must match the struct (asset_id, amount, timestamp,
 *     destination_network): the extension branch signs JSON.stringify of this
 *     object and the server verifies against serde_json::to_string of its own
 *     parse.
 *
 * `amount` is typed `string` so a number cannot reach here again; the caller
 * supplies canonicalAmountText (lib/amount/amountFormat.ts). OFE stringifies
 * the extension branch only.
 */

export const createWithdrawSigningPayload = (
  payload: WithdrawPayload,
  api: ApiPromise,
  isExtensionSigner: boolean
) => {
  if (isExtensionSigner) {
    return {
      asset_id: { asset: payload.asset },
      amount: payload.amount,
      timestamp: getNonce(),
      destination_network: null,
    };
  }
  const data = {
    asset_id:
      payload.asset === "PDEX" ? { polkadex: null } : { asset: payload.asset },
    amount: payload.amount,
    timestamp: getNonce(),
    destination_network: null,
  };
  return data;
};
