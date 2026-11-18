// The Pro form's order options and what an order did (venue api.md section 5.1). The Pro view
// uses the trade's own terms, so this deck is not held to the Simple view's word list.
export const ORDER_OPTIONS = {
  tif: "Time in force",
  tifs: {
    gtc: "Good till cancelled",
    ioc: "Immediate or cancel",
    fok: "Fill or kill",
  },
  tifHelp: {
    gtc: "Waits in the book until it fills or you cancel it.",
    ioc: "Trades what it can at once. The rest is cancelled.",
    fok: "Trades in full at once, or not at all.",
  },
  postOnly: "Post only",
  postOnlyHelp: "Placed only if it waits in the book. Refused if it would trade at once.",
  expires: "Expires",
  expiries: {
    never: "Never",
    "10m": "In 10 minutes",
    "1h": "In 1 hour",
    "1d": "In 1 day",
    "7d": "In 7 days",
  },
  expiresHelp: "Leaves the book at that time if it has not filled.",
  result: {
    resting: "Order placed",
    all: "Order filled",
    part: "Order filled in part. The rest was cancelled.",
    none: "Nothing traded, so the order was cancelled.",
    unknown: "Order sent. Check your open orders and history for what it did.",
  },
} as const;
