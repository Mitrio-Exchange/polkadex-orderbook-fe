// The words the screens show, from the app's own copy decks (src/copy), so a word the app renames
// is renamed here too. Only decks whose imports stay inside src/copy, so the suite loads them as they are.
export { ADVANCED_ORDER } from "../../src/copy/advancedOrder";
export { COLLECT } from "../../src/copy/collect";
export { CONNECT_WALLET } from "../../src/copy/connectWallet";
export { DEVICE_SETUP } from "../../src/copy/deviceSetup";
export { DEVICE_TRADE } from "../../src/copy/deviceTrade";
export { MOVE_FUNDS } from "../../src/copy/moveFunds";
export { ORDER_OPTIONS } from "../../src/copy/orderOptions";
export { SETUP_REVIEW } from "../../src/copy/setupReview";
export { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
export { TERMS } from "../../src/copy/terms";
export { TRANSFER_PROGRESS } from "../../src/copy/transferProgress";

// Any one of these sentences, matched as written.
export const anyOf = (...texts: string[]) => new RegExp(texts.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"));
