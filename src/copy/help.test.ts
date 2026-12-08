import { expect, it } from "vitest";
import { HELP_TOPICS } from "./help";

it.each([
  ["setup", /connect.*wallet/i], ["permissions", /limit/i], ["add", /ready to trade/i],
  ["funds", /held/i], ["limits", /buy.*price|price.*buy/i], ["waits", /check.*history/i],
  ["send", /wallet/i], ["bridge", /arriv/i], ["recovery", /backup file/i],
] as const)("answers the %s question in the shared copy deck", (topic, answer) => {
  expect(HELP_TOPICS[topic].body).toMatch(answer);
});
