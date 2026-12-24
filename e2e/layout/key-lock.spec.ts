import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { KEY_LOCK as T } from "../../src/copy/keyLock";
import { UNLOCK } from "../../src/copy/unlock";

/*
  The shipping lock against Chrome's own virtual passkey device: real WebAuthn, real key store.
  Passkeys need a name, not an IP address, so this page is opened as localhost.
*/
const URL = "http://localhost:5192/e2e/layout/index.html?keyLock";
const PASSWORD = "correct horse battery";
type Device = { cdp: CDPSession; id: string };

const device = async (page: Page, prf = true): Promise<Device> => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", ctap2Version: "ctap2_1", transport: "internal", hasResidentKey: true, hasUserVerification: true,
    isUserVerified: true, automaticPresenceSimulation: true, hasPrf: prf,
  } });
  return { cdp, id: authenticatorId };
};
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const start = async (page: Page) => {
  await page.goto(URL);
  await press(page, "Make a key");
  await press(page, T.title);
};
const used = (page: Page, times: number) => expect(page.getByText(`Used ${times}`, { exact: true })).toBeVisible();

test("a passkey locks the key, opens it after a reload, and the lock can be removed", async ({ page }) => {
  const { cdp, id } = await device(page);
  await start(page);
  await press(page, T.usePasskey);
  await expect(page.getByText(T.created)).toBeVisible();
  await press(page, T.finish);
  await expect(page.getByText(T.locked)).toBeVisible();
  expect((await cdp.send("WebAuthn.getCredentials", { authenticatorId: id })).credentials).toHaveLength(1);

  await page.reload();
  await press(page, "Use the key");
  const prompt = page.getByRole("dialog", { name: UNLOCK.title });
  await expect(prompt.locator('input[type="password"]')).toHaveCount(0);
  await used(page, 0);
  await prompt.getByRole("button", { name: T.open }).click();
  await used(page, 1);

  await page.reload();
  await press(page, T.title);
  await expect(page.getByText(T.passkey)).toBeVisible();
  await press(page, T.remove);
  await page.getByRole("dialog").getByRole("button", { name: T.open }).click();
  await expect(page.getByText(T.removed)).toBeVisible();
  await page.reload();
  await press(page, "Use the key");
  await used(page, 1);
});

test("a person who fails the device's check cannot open the key", async ({ page }) => {
  const { cdp, id } = await device(page);
  await start(page);
  await press(page, T.usePasskey);
  await press(page, T.finish);
  await expect(page.getByText(T.locked)).toBeVisible();
  await page.reload();
  await cdp.send("WebAuthn.setUserVerified", { authenticatorId: id, isUserVerified: false });
  await press(page, "Use the key");
  await page.getByRole("dialog").getByRole("button", { name: T.open }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText(T.openFailed);
  await used(page, 0);
});

test("a deleted passkey opens nothing, and the prompt says what to do", async ({ page }) => {
  const { cdp, id } = await device(page);
  await start(page);
  await press(page, T.usePasskey);
  await press(page, T.finish);
  await expect(page.getByText(T.locked)).toBeVisible();
  await page.reload();
  await cdp.send("WebAuthn.clearCredentials", { authenticatorId: id });
  await press(page, "Use the key");
  await page.getByRole("dialog").getByRole("button", { name: T.open }).click();
  // Chrome keeps its own window open for another device. Leaving the prompt ends the request.
  await used(page, 0);
  await expect(page.getByRole("dialog").getByText(T.opening).or(page.getByRole("dialog").getByText(T.deleted))).toBeVisible();
});

test("a passkey that cannot lock a key changes nothing", async ({ page }) => {
  await device(page, false);
  await start(page);
  await press(page, T.usePasskey);
  await expect(page.getByRole("alert")).toHaveText(T.passkeyUnsupported);
  await page.reload();
  await press(page, "Use the key");
  await used(page, 1);
});

test("without a passkey device only the password is offered, and it works after a reload", async ({ page }) => {
  await start(page);
  await expect(page.getByText(T.noPasskeys)).toBeVisible();
  await expect(page.getByRole("button", { name: T.usePasskey })).toHaveCount(0);
  await press(page, T.usePassword);
  await page.getByLabel(T.newPassword).fill(PASSWORD);
  await page.getByLabel(T.repeat).fill(PASSWORD);
  await press(page, T.savePassword);
  await expect(page.getByText(T.locked)).toBeVisible();
  await page.reload();
  await press(page, "Use the key");
  const field = page.getByRole("dialog").getByLabel(UNLOCK.password);
  await field.fill("another password here");
  await field.press("Enter");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText(UNLOCK.wrongPassword);
  await field.fill(PASSWORD);
  await field.press("Enter");
  await used(page, 1);
});

for (const [width, text] of [[320, 100], [390, 200]] as const) {
  test(`every control is reachable at ${width}px and ${text}% text`, async ({ page }) => {
    await device(page);
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`${URL}&text=${text}`);
    await press(page, "Make a key");
    await press(page, T.title);
    for (const name of [T.usePasskey, T.usePassword]) {
      const box = (await page.getByRole("button", { name, exact: true }).boundingBox())!;
      expect(box.height, name).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width, name).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
