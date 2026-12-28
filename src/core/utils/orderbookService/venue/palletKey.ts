// polkadot.js names a pallet in lower camel case: VenueSettlement is api.query.venueSettlement.
export const palletKey = (pallet: string): string => pallet.charAt(0).toLowerCase() + pallet.slice(1);
