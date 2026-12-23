import { expect, test } from "@playwright/test";
import { HOSTING } from "../../src/copy/hosting";
import { TERMS } from "../../src/copy/terms";

test("a page that frames the static release never reaches a wallet", async ({ page, baseURL }) => {
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.setContent(`<iframe title="release" src="${baseURL}" width="1200" height="700"></iframe>`);
  const release = page.frameLocator("iframe");
  await expect(release.getByRole("heading", { name: HOSTING.framedTitle })).toBeVisible();
  await expect(release.getByRole("button")).toHaveCount(0);
  await page.goto("./");
  await expect(page.getByRole("heading", { name: HOSTING.framedTitle })).toHaveCount(0);
  await expect(page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first()).toBeVisible();
});
