import { expect, it } from "vitest";
import { noticeParts } from "./noticeParts";

it.each([
  ["12345678901234567890.125 PDEX at 1.20 USDT", "12|345|678|901|234|567|890.|125 PDEX at 1.20 USDT"],
  ["You asked to buy 12,345,678.00000001 PDEX for USDT.", "You asked to buy 12,|345,|678.|000|000|01 PDEX for USDT."],
  ["9007199254740993.01 of 9007199254740993.02 PDEX traded in PDEX/USDT. The last 0.01 PDEX was cancelled.",
   "9|007|199|254|740|993.|01 of 9|007|199|254|740|993.|02 PDEX traded in PDEX/USDT. The last 0.01 PDEX was cancelled."],
  ["0.000000000000000001 vDOT at 123456.0000 USDT", "0.|000|000|000|000|000|001 vDOT at 123|456.|000|0 USDT"],
  ["Add funds: 000012345 PDEX", "Add funds: 000|012|345 PDEX"],
  ["-1234567.250 PDEX at +9876 USDT.", "-1|234|567.|250 PDEX at +9|876 USDT."],
  ["100.125 PDEX", "100.|125 PDEX"],
])("keeps the original quantity and its units in %s", (text, marked) => {
  const parts = noticeParts(text);
  expect(parts.join("")).toBe(text);
  expect(parts).toEqual(marked.split("|"));
});

it.each([
  "", "0.5 PDEX at 1.20 USDT", "Some PDEX traded. We could not read how much.",
  "Try again in 2026 after the update.", "Ticket #12345678 and ID12345678 are unchanged",
  "https://example.org/12345678 PDEX", "0x0123456789ABCDEF", "1e123456 USDT",
  "12,34,5678 PDEX", "1.2.345678 PDEX", "0.001 PDEX at 99 USDT",
])("leaves short amounts and unrelated text intact in %s", text => {
  expect(noticeParts(text)).toEqual([text]);
});
