// Funding to trading: the wallet signs the deposit extrinsic, the venue credits it at finality
// (API guide 4.8), and the screens say so: the transfer result, the wallet page and Activity.
import { expect, test } from "@playwright/test";

import { close, hasStorage, open, said } from "../lib/app";
import { chain, holdings, pairOf } from "../lib/chain";
import { ACCOUNTS, type Role } from "../lib/env";
import { RESULT, assetRow } from "../lib/ui";
import { MOVE_FUNDS, TRANSFER_PROGRESS } from "../lib/words";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
test.describe.configure({ mode: "serial" });

for (const [ticker, amount] of [["VQ", "100"], ["Unit", "5"]] as const) {
  test(`moves ${amount} ${ticker} from funding to trading`, async ({ browser }, info) => {
    test.skip(!hasStorage("fe1"), "the device setup did not complete");
    test.setTimeout(4 * 60_000);
    const app = await open(browser, { roles: ROLES, storage: "fe1" });
    const before = await holdings(await chain(), pairOf(ACCOUNTS.direct).address);
    try {
      await app.page.goto("/wallet/transfer?direction=to-trading");
      await app.page.getByLabel(MOVE_FUNDS.coin).selectOption({ label: ticker });
      await app.page.getByPlaceholder("0.00").fill(amount);
      await said(app.page, info, "form");
      await app.page.getByRole("button", { name: MOVE_FUNDS.confirm }).click();
      await expect(app.page.getByText(RESULT).first()).toBeVisible({ timeout: 120_000 });
      const result = await said(app.page, info, "result");
      info.annotations.push({ type: "result", description: result.slice(0, 400) });
      expect(result).toContain(TRANSFER_PROGRESS.finalized);
      await expect.poll(async () => (await holdings(await chain(), pairOf(ACCOUNTS.direct).address)).quote + (await holdings(await chain(), pairOf(ACCOUNTS.direct).address)).native,
        { timeout: 60_000 }).toBeLessThan(before.quote + before.native);
      await app.page.goto("/wallet");
      await expect.poll(() => assetRow(app.page, ticker), { timeout: 90_000 }).toMatch(new RegExp(`${ticker}.*\\d`));
      await said(app.page, info, "wallet");
      await app.page.goto("/wallet/activity?tab=deposits");
      await said(app.page, info, "activity-deposits");
    } finally { await close(app, info); }
  });
}
