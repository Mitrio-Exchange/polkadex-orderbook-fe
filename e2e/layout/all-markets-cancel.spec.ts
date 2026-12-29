import { UNLOCK } from "../../src/copy/unlock";
import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TRADE_VIEW } from "../../src/copy/tradeView";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [639, 360, 200], [640, 360, 100], [640, 360, 200], [1280, 720, 100]]) {
  test(`account-wide cancellation at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?allMarketsCancel&connected&text=${text}`);
    const action = { name: TERMINAL.bulk(3), exact: true };
    const trigger = page.getByRole("button", action);
    await expect(trigger).toBeEnabled();
    expect.soft((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect.soft(trigger).toBeInViewport({ ratio: 0.99 });
    if (text === 200) {
      const font = await trigger.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      expect.soft(font).toBeGreaterThanOrEqual(26);
    }
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
    await expect(dialog).toBeFocused();
    await expect.soft(dialog).toBeInViewport({ ratio: 0.99, timeout: 700 });
    await expect.soft(dialog.getByRole("heading")).toBeInViewport({ ratio: 0.99, timeout: 700 });
    await expect(dialog.getByRole("button", action)).toHaveAccessibleDescription(
      [TERMINAL.waiting(3), TERMINAL.scope, TRADE_VIEW.losePlace].join(" "), { timeout: 1200 },
    );
    const keep = dialog.getByRole("button", { name: TERMINAL.keep });
    for (const button of [keep, dialog.getByRole("button", action)]) {
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      const box = (await button.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 700 });
    }
    expect.soft(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Tab");
    await expect(keep).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.getByRole("button", action)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(keep).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

for (const [route, name] of [["marketCancel", TERMINAL.marketCancel("Unit/VQ")], ["allMarketsCancel", TERMINAL.bulk(3)]]) {
  test(`connects the device warning to the ${route} trigger`, async ({ page }) => {
    await page.goto(`/e2e/layout/index.html?${route}&blockedCancel&connected`);
    const warning = page.getByRole("alert");
    await expect(warning).toBeVisible();
    await expect(page.getByRole("button", { name, exact: true })).toHaveAccessibleDescription(await warning.innerText());
  });

  test(`returns to the original ${route} trigger after dismissing unlock`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/e2e/layout/index.html?${route}&lockedCancel&connected&text=200`);
    const trigger = page.getByRole("button", { name, exact: true });
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
    await dialog.getByRole("button", { name, exact: true }).press("Enter");
    await expect(page.getByLabel(UNLOCK.password, { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(trigger).toBeFocused({ timeout: 1200 });
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [1280, 720, 100]]) {
    test(`cancellation sheet shows keyboard focus in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?allMarketsCancel&connected&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const trigger = page.getByRole("button", { name: TERMINAL.bulk(3), exact: true });
      await trigger.press("Enter");
      const sheet = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
      await expect(sheet).toBeFocused();
      await expect(sheet).toBeInViewport({ ratio: 0.99 });
      const outline = await sheet.evaluate(el => {
        const css = getComputedStyle(el);
        return {
          style: css.outlineStyle, colour: css.outlineColor, width: parseFloat(css.outlineWidth),
          offset: parseFloat(css.outlineOffset), overflow: el.scrollWidth - el.clientWidth,
        };
      });
      expect.soft(outline.style).toBe("solid");
      expect.soft(outline.colour).toBe(theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)");
      expect.soft(outline.width).toBeGreaterThanOrEqual(2);
      // The phone sheet can touch every edge of the viewport. Keep the full line inside it.
      if (width === 320) expect.soft(outline.offset + outline.width).toBeLessThanOrEqual(0);
      expect.soft(outline.overflow).toBeLessThanOrEqual(0);
      await page.keyboard.press("Tab");
      await expect(sheet.getByRole("button", { name: TERMINAL.keep })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });
  }
}

for (const [width, text] of [[320, 100], [320, 200], [1280, 100]]) {
  test(`market cancellation device warning scales at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/e2e/layout/index.html?marketCancel&blockedCancel&connected&text=${text}`);
    const warning = page.getByRole("alert");
    await expect(warning).toBeVisible();
    await expect(page.getByRole("button", { name: TERMINAL.marketCancel("Unit/VQ") }))
      .toHaveAccessibleDescription(await warning.innerText());
    expect.soft(await warning.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12 * text / 100);
    expect(await warning.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
  });
}
