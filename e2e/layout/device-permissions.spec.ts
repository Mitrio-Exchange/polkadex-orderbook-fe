import { checkPermissionLayout, checkPermissionText } from "../device-permission-layout";
import { expect, test } from "@playwright/test";
import { DEVICE_ACCESS as T } from "../../src/copy/deviceAccess";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const text of [100, 200]) {
  test(`linked limits fit at 320px and ${text}% text and open by touch and keyboard`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/e2e/layout/index.html?permissions&text=${text}`);
    const summary = page.locator("main summary");
    await expect.soft(summary).toHaveAccessibleName(T.details + " Device 2", { timeout: 1500 });
    await page.evaluate(() => document.fonts.ready);
    await summary.scrollIntoViewIfNeeded();
    const box = (await summary.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    const raw = page.getByText(T.rawPerOrder);
    await summary.tap();
    await expect(raw).toBeVisible();
    expect(await page.locator("main").evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    await summary.focus();
    await page.keyboard.press("Space");
    await expect(raw).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(raw).toBeVisible();
    await expect(summary).toBeFocused();
  });
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 1280]) {
    for (const text of [100, 200, 400]) {
      test(`Device permission labels in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/e2e/layout/index.html?permissions&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const list = page.getByRole("main").locator("dl").first();
        await expect(list.getByRole("term")).toHaveText([T.pairs, T.perOrder, T.rolling, T.expires]);
        const market = "native_local:18446744073709551615";
        const cap = "340282366920938463463374607431768211455";
        const limit = T.rawUnits("340,282,366,920,938,463,463,374,607,431,768,211,455");
        await expect(list.getByRole("definition")).toHaveText([
          market.replace("_", " / "), limit, T.noLimit, "18,446,744,073,709,551,615",
        ]);
        await expect(page.getByText(T.notExpired)).toBeVisible();
        await expect(page.getByText(T.unitUnknown)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        await checkPermissionLayout(list, width, text);

        const summary = page.locator("main summary");
        await expect(summary).toHaveAccessibleName(T.details + " Device 2");
        await summary.tap();
        const raw = page.getByText(cap, { exact: true });
        await expect(raw).toBeVisible();
        const details = page.locator("main details");
        await expect(details.getByRole("term")).toHaveText([T.rawPerOrder, T.rawRolling]);
        await expect(details.getByRole("definition")).toHaveText([cap, T.noLimit]);
        await checkPermissionLayout(details.locator("dl"), width, text, 2);
        await checkPermissionText(summary, width, text);
        await expect(page.getByText(market, { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await summary.focus();
        await page.keyboard.press("Space");
        await expect(raw).toBeHidden();
        await page.keyboard.press("Enter");
        await expect(raw).toBeVisible();
        await expect(summary).toBeFocused();
      });
    }
  }
}

test("Device permission labels retain the expired warning and both caps", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?permissions=expired&text=200");
  await expect(page.getByText(T.expired)).toBeVisible();
  await expect(page.getByText(T.notExpired)).toHaveCount(0);
  await expect(page.getByText(T.rawUnits("12,345"))).toBeVisible();
  await expect(page.getByText(T.remainingUnknown)).toBeVisible();
  await expect(page.getByText(T.windowUnknown)).toBeVisible();
  await page.locator("main summary").press("Enter");
  await expect(page.getByText("12345", { exact: true })).toBeVisible();
});

for (const width of [320, 1280]) {
  test(`Permission details keep keyboard focus through repeated taps and keys at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 800 });
    await page.goto("/e2e/layout/index.html?permissions");
    const summary = page.locator("main summary");
    const details = page.locator("main details");
    const cap = page.getByText("340282366920938463463374607431768211455", { exact: true });
    await expect(summary).toHaveAccessibleName(T.details + " Device 2");
    await page.evaluate(() => document.fonts.ready);
    for (const text of [100, 200]) {
      await page.evaluate(size => document.documentElement.style.fontSize = size + "%", text);
      for (let cycle = 0; cycle < 3; cycle++) {
        await summary.tap();
        await expect(cap).toBeVisible();
        await expect(details).toHaveJSProperty("open", true);
        await summary.focus();
        await page.keyboard.press("Space");
        await expect(details).toHaveJSProperty("open", false);
        await expect(cap).toBeHidden();
        await expect(summary).toBeFocused();
        const view = await summary.evaluate(el => {
          const box = el.getBoundingClientRect();
          const css = getComputedStyle(el);
          return {
            ring: css.outlineStyle === "solid" && parseFloat(css.outlineWidth) >= 2 &&
              css.outlineColor === getComputedStyle(document.body).color,
            fits: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth,
            target: Math.min(box.width, box.height) >= 44,
          };
        });
        expect.soft(view, `${text}% cycle ${cycle + 1}`).toEqual({ ring: true, fits: true, target: true });
        const clear = await summary.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const label = range.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return Math.min(label.top - box.top, box.bottom - label.bottom, parseFloat(getComputedStyle(el).paddingLeft));
        });
        expect.soft(clear, "marker and label clear of the inset ring").toBeGreaterThanOrEqual(4);
        await page.keyboard.press("Enter");
        await expect(details).toHaveJSProperty("open", true);
        await expect(cap).toBeVisible();
        await expect(summary).toBeFocused();
        await summary.tap();
        await expect(details).toHaveJSProperty("open", false);
        await expect(cap).toBeHidden();
      }
    }
  });
}

for (const text of [100, 200]) {
  test(`Held Space after a tap closes the exact cap at ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/e2e/layout/index.html?permissions&text=${text}`);
    const summary = page.locator("main summary");
    const cap = page.getByText("340282366920938463463374607431768211455", { exact: true });
    await page.evaluate(() => document.fonts.ready);
    // Hold through the end of the touch highlight, starting immediately after the tap.
    await summary.evaluate(el => {
      el.addEventListener("keydown", () => {
        el.toggleAttribute("data-touch-active", el.matches(":active"));
      }, { once: true, capture: true });
    });
    await summary.tap();
    await page.keyboard.down("Space");
    await expect(summary).toBeFocused();
    await expect(cap).toBeVisible();
    await expect(summary).not.toHaveCSS("outline-style", "none");
    // Native Space without a lingering tap stays active until release.
    if (await summary.evaluate(el => el.hasAttribute("data-touch-active"))) {
      await expect.poll(() => summary.evaluate(el => el.matches(":active"))).toBe(false);
    }
    await page.keyboard.up("Space");
    await expect(page.locator("main details")).toHaveJSProperty("open", false);
    await expect(cap).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(cap).toBeVisible();
    await expect(summary).toBeFocused();
  });
}

for (const action of ["Escape", "second tap"]) {
  test(`Space after a tap cancelled by ${action} does not toggle again on release`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/e2e/layout/index.html?permissions");
    const summary = page.locator("main summary");
    const details = page.locator("main details");
    await summary.tap();
    await page.keyboard.down("Space");
    if (action === "Escape") await page.keyboard.press("Escape");
    else await summary.tap();
    await expect(details).toHaveJSProperty("open", action === "Escape");
    await page.keyboard.up("Space");
    await expect(details).toHaveJSProperty("open", action === "Escape");
    await expect(summary).toBeFocused();
  });
}
