// Trading to funding: the wallet signs the request (wrapped), the venue debits it at once, a snapshot
// takes it, and the verifiers claim it on chain with nothing asked of the user (ruling 74, API guide
// 4.9). The test records every status Activity shows on the way, and what it offers the user.
import { expect, test } from "@playwright/test";

import { close, hasStorage, open, said } from "../lib/app";
import { chain, holdings, pairOf } from "../lib/chain";
import { ACCOUNTS, type Role } from "../lib/env";
import { RESULT, activity } from "../lib/ui";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
const AMOUNT = "5";

test("a withdrawal reaches the funding account with no claim by the user", async ({ browser }, info) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  test.setTimeout(30 * 60_000);
  const who = pairOf(ACCOUNTS.direct).address;
  const before = (await holdings(await chain(), who)).quote;
  const app = await open(browser, { roles: ROLES, storage: "fe1" });
  try {
    await app.page.goto("/wallet/transfer?direction=to-funding");
    await app.page.getByLabel("Asset").selectOption({ label: "VQ" });
    await app.page.getByPlaceholder("0.00").fill(AMOUNT);
    await app.page.getByRole("button", { name: "Move to funding" }).click();
    await expect(app.page.getByText(RESULT).first()).toBeVisible({ timeout: 90_000 });
    const result = await said(app.page, info, "requested");
    info.annotations.push({ type: "result", description: result.slice(0, 400) });

    // Activity, as a user who comes back to look: what it says, and whether it offers a claim.
    const seen: string[] = [];
    const t0 = Date.now();
    const deadline = t0 + 25 * 60_000;
    let arrived = false;
    while (Date.now() < deadline && !arrived) {
      await activity(app.page, "withdrawals");
      const text = (await app.page.locator("main").innerText().catch(() => "")).replace(/\s+/g, " ");
      const status = text.match(/(PENDING|READY|WAITING|DISPUTED|CLAIMED|RETURNED|REVOKED)[^|]{0,80}/g)?.slice(0, 3).join(" / ") ?? "no status";
      const offer = (await app.page.getByRole("button", { name: /Claim|Connect to claim/ }).count()) > 0 ? " [claim button shown]" : "";
      const card = text.match(/(withdrawals? (is|are) (settling|being paid|ready to claim)[^.]*\.[^.]*\.)/i)?.[1] ?? "";
      const line = `${status}${offer}${card ? ` [card: ${card}]` : ""}`;
      if (seen[seen.length - 1]?.replace(/^\d+s /, "") !== line) seen.push(`${Math.round((Date.now() - t0) / 1000)}s ${line}`);
      arrived = (await holdings(await chain(), who)).quote >= before + 5_000_000n;
      if (!arrived) await app.page.waitForTimeout(20_000);
    }
    await said(app.page, info, "activity-final");
    info.annotations.push({ type: "statuses", description: seen.join(" -> ") });
    await info.attach("statuses.txt", { body: seen.join("\n"), contentType: "text/plain" });
    expect(arrived, "the withdrawal reached the funding account").toBe(true);
    expect(app.wallet.signed.map((s) => s.kind), "the wallet signed the request only, no claim").toEqual(["raw"]);
  } finally { await close(app, info); }
});
