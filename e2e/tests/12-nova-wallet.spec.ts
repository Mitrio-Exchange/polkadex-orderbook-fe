// Drive the shipping account provider with Nova's documented browser marker and Polkadot.js bridge.
import { expect, test } from "@playwright/test";
import { CONNECT_WALLET, DEVICE_SETUP, SETUP_REVIEW, TERMS } from "../lib/words";

declare global {
  interface Window {
    recordNovaRequest: () => Promise<void>;
  }
}

test.use({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (iPhone)" });

test("a late Nova bridge can refuse and then share an account on the same market", async ({ page }) => {
  let requests = 0;
  await page.exposeFunction("recordNovaRequest", () => { requests += 1; });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first().click();
  const check = page.getByRole("button", { name: CONNECT_WALLET.recheck });
  await expect(check).toBeVisible();
  const route = page.url();

  await check.evaluate((button) => {
    let declined = false;
    const account = { address: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", name: "Nova test account", type: "sr25519" };
    const bridge = {
      enable: async () => {
        await window.recordNovaRequest();
        if (!declined) {
          declined = true;
          throw new Error("Permission declined");
        }
        return {
          accounts: {
            get: async () => [account],
            subscribe: (cb: (accounts: typeof account[]) => void) => { cb([account]); return () => {}; },
          },
        };
      },
    };
    // Make the bridge available just before discovery, independently of the provider's polling timer.
    button.addEventListener("click", () => {
      Object.assign(window, { walletExtension: { isNovaWallet: true }, injectedWeb3: { "polkadot-js": bridge } });
    }, { once: true, capture: true });
  });
  await check.click();
  const nova = page.getByRole("button", { name: /Nova Wallet/ });
  await expect(nova).toBeEnabled();
  expect(requests).toBe(0);
  await nova.click();
  await expect(page.getByRole("alert").filter({ hasText: DEVICE_SETUP.walletRefused })).toBeVisible();
  expect(requests).toBe(1);
  await nova.click();
  await expect(page.getByRole("button", { name: /Nova test account/ })).toBeVisible();
  expect(requests).toBe(2);
  expect(page.url()).toBe(route);
});

test("a phone can copy its market without sending a draft to the wallet browser", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/trading/UnitVQ?view=simple&source=private#draft");
  const amount = page.getByRole("textbox").first();
  await amount.fill("123.456");
  await page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first().click();
  const link = page.getByRole("link", { name: "Market link for your wallet" });
  const copy = page.getByRole("button", { name: "Copy the market link" });
  await expect(link).toBeVisible();
  const expected = new URL("/trading/UnitVQ?view=simple", page.url()).href;
  expect(await link.evaluate(el => (el as HTMLAnchorElement).href)).toBe(expected);
  for (const target of [link, copy]) {
    const box = (await target.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await link.focus();
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "You can paste the market link now." })).toBeVisible();
  await expect(copy).toBeFocused();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(expected);
  const fresh = await browser.newContext();
  try {
    const destination = await fresh.newPage();
    await destination.goto(copied);
    await expect(destination.getByRole("tab", { name: "Buy", exact: true })).toBeVisible();
    await expect(destination.getByRole("textbox").first()).toHaveValue("");
  } finally {
    await fresh.close();
  }
  await page.keyboard.press("Escape");
  await expect(amount).toHaveValue("123.456");
});

test("keeps the keyboard inside Get a wallet and returns it to Connect wallet", async ({ page }) => {
  await page.goto("/trading/UnitVQ?view=simple");
  const opener = page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first();
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
  await expect(dialog.getByRole("heading", { name: CONNECT_WALLET.getWallet })).toBeVisible();
  await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  const first = dialog.getByRole("button", { name: "Close" });
  const last = dialog.getByRole("button", { name: SETUP_REVIEW.advanced });
  await first.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("keeps the wallet keyboard active when the current setup action disappears", async ({ page }) => {
  await page.goto("/trading/UnitVQ?view=simple");
  const opener = page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
  await dialog.getByRole("button", { name: SETUP_REVIEW.advanced }).press("Enter");
  await expect(dialog.getByText(SETUP_REVIEW.importAfterWallet)).toBeVisible();
  await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Tab");
  await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("keeps the dialog keyboard active while the selected wallet button is disabled", async ({ page }) => {
  await page.goto("/trading/UnitVQ?view=simple");
  const opener = page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
  const check = dialog.getByRole("button", { name: CONNECT_WALLET.recheck });
  await check.evaluate(button => button.addEventListener("click", () => {
    Object.assign(window, { walletExtension: { isNovaWallet: true },
      injectedWeb3: { "polkadot-js": { enable: () => new Promise(() => {}) } } });
  }, { once: true, capture: true }));
  await check.click();
  const nova = dialog.getByRole("button", { name: /Nova Wallet/ });
  await nova.press("Enter");
  await expect(nova).toBeDisabled();
  await expect(dialog.getByText(DEVICE_SETUP.walletAsking)).toBeVisible();
  await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test.describe("wallet setup touch targets", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const [width, height, text] of [[320, 844, 100], [320, 844, 200], [320, 844, 400], [320, 568, 400], [820, 420, 100]]) {
    test(`all setup actions fit and can be reached at ${width}x${height} with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/trading/UnitVQ?view=simple");
      await page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first().tap();
      const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
      await expect(dialog.getByRole("heading", { name: CONNECT_WALLET.getWallet })).toBeVisible();
      const close = dialog.getByRole("button", { name: "Close" });
      const retry = dialog.getByRole("button", { name: CONNECT_WALLET.recheck });
      const more = dialog.getByRole("button", { name: SETUP_REVIEW.advanced });
      const actions = [
        close, dialog.getByRole("link", { name: "Nova Wallet" }), dialog.getByRole("link", { name: "SubWallet" }),
        dialog.getByRole("link", { name: CONNECT_WALLET.marketLink }),
        dialog.getByRole("button", { name: CONNECT_WALLET.copyMarket }), retry, more,
      ];
      const normal = await Promise.all(actions.map(action => action.evaluate(el => parseFloat(getComputedStyle(el).fontSize))));
      await page.evaluate(scale => { document.documentElement.style.fontSize = scale + "%"; }, text);
      await dialog.evaluate(async el => {
        await document.fonts.ready;
        await Promise.all(el.getAnimations().map(animation => animation.finished));
      });
      expect.soft(await dialog.evaluate((el, max) => el.scrollWidth <= el.clientWidth + 1 &&
        el.getBoundingClientRect().width <= max, width)).toBe(true);
      for (const [i, action] of actions.entries()) {
        const box = await action.evaluate((el, bounds) => {
          el.scrollIntoView({ block: "center", inline: "nearest" });
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return {
            label: el.getAttribute("aria-label") || el.textContent || "",
            size: parseFloat(getComputedStyle(el).fontSize),
            touch: rect.width >= 44 && rect.height >= 44,
            reachable: rect.left >= -1 && rect.right <= bounds.width + 1 && rect.top >= -1 &&
              rect.bottom <= bounds.height + 1 && el.contains(hit),
            fits: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
          };
        }, { width, height });
        expect.soft(box.size, box.label).toBeGreaterThanOrEqual(normal[i] * text / 100 - 0.1);
        expect.soft(box, box.label).toMatchObject({ touch: true, reachable: true, fits: true });
      }
      if (width === 820) {
        await close.tap({ timeout: 1500 });
        await expect(dialog).toHaveCount(0);
      }
      if (text === 100 && width === 320) {
        await retry.tap();
        await expect(dialog.getByText(CONNECT_WALLET.notFound)).toBeVisible();
        await more.tap();
        await expect(dialog.getByText(SETUP_REVIEW.importAfterWallet)).toBeVisible();
        await close.tap();
        await expect(dialog).toHaveCount(0);
      }
    });
  }
});

for (const preference of ["reduce", "no-preference"] as const) {
  test(`Simple trade motion with ${preference}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: preference });
    await page.goto("/trading/UnitVQ?view=simple");
    // Hold real entry animations so even a slow runner can inspect their keyframes.
    await page.addStyleTag({ content: '[role="dialog"] { animation-play-state: paused !important; }' });
    const main = page.getByRole("main");
    const sell = main.getByRole("tab", { name: "Sell", exact: true });
    await sell.click();
    await expect(sell).toHaveAttribute("aria-selected", "true");
    const connect = main.getByRole("button", { name: TERMS.connectWallet, exact: true });
    for (const control of [sell, connect]) {
      const duration = await control.evaluate(el => parseFloat(getComputedStyle(el).transitionDuration));
      if (preference === "reduce") expect.soft(duration, "control transition").toBe(0);
      else expect.soft(duration).toBeGreaterThan(0);
    }
    if (preference === "no-preference") {
      await expect(sell).toHaveCSS("transition-property", "box-shadow", { timeout: 1000 });
    }
    for (const name of [TERMS.setMyPrice, TERMS.connectWallet]) {
      const opener = main.getByRole("button", { name, exact: true });
      await opener.click();
      const dialog = page.getByRole("dialog", { name: name === TERMS.connectWallet ? CONNECT_WALLET.title : name });
      await expect(dialog).toBeVisible();
      const frames = await dialog.evaluate(el => el.getAnimations().flatMap(animation =>
        animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : []));
      expect(frames.map(frame => frame.opacity)).toEqual(["0", "1"]);
      const moves = frames.some(frame => frame.transform && frame.transform !== "none");
      expect.soft(moves, name).toBe(preference === "no-preference");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
    }
  });
}
