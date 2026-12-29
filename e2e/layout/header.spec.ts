import { expect, test } from "@playwright/test";
import { BRAND } from "../../src/config/brand";
import { SHELL } from "../../src/copy/shell";

// Shipping header and CSS with presentation-only data; no wallet or venue writes.
for (const connected of [false, true]) {
  for (const width of [320, 390, 767, 768, 880, 1023, 1024, 1440]) {
    test(`header at ${width}px, ${connected ? "connected" : "signed out"}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/e2e/layout/index.html?header&text=100${connected ? "&connected" : ""}`);
      const header = page.getByRole("banner");
      const home = header.getByRole("link", { name: SHELL.home(BRAND.name), exact: true });
      await expect(home).toBeVisible();
      await expect(header.getByRole("button", {
        name: connected ? new RegExp("^" + SHELL.wallet("")) : SHELL.connect,
      })).toBeVisible();

      const addFunds = header.getByRole("button", { name: SHELL.addFunds, exact: true });
      if (connected && width >= 1024) await expect(addFunds).toBeVisible();
      else await expect(addFunds).toBeHidden();

      const logo = home.getByRole("img", { name: BRAND.name, exact: true });
      const box = await logo.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThan(0);
      // The phone mark is nearly square; the full lockup is over four times wider.
      if (width < 768) expect.soft(box!.width / box!.height).toBeLessThan(1.2);
      else expect(box!.width / box!.height).toBeGreaterThan(4);

      await page.evaluate(() => window.scrollTo(0, 400));
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      const scrolled = await header.boundingBox();
      if (width < 768) expect(scrolled!.y + scrolled!.height).toBeLessThanOrEqual(0);
      else expect(scrolled!.y).toBe(0);
      if (width >= 768) {
        await expect(header.getByRole("link", { name: "Home", exact: true })).toBeVisible();
        const spread = await header.evaluate(el => {
          const children = [el.firstElementChild!, el.lastElementChild!].map(c => c.getBoundingClientRect());
          return Math.abs(children[0].top + children[0].height / 2 - children[1].top - children[1].height / 2);
        });
        expect(spread, "header controls stay on one row").toBeLessThanOrEqual(1);
      }
      const overflow = await header.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
}

for (const width of [320, 390]) {
  test(`phone controls remain reachable at ${width}px and 200% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/e2e/layout/index.html?header&text=200");
    const header = page.getByRole("banner");
    for (const name of [SHELL.connect, SHELL.openMenu]) {
      const control = header.getByRole("button", { name, exact: true });
      await expect(control).toBeVisible();
      const rect = await control.boundingBox();
      expect(rect).not.toBeNull();
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
    }
    expect(await header.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

for (const connected of [false, true]) {
  test(`phone header links and buttons meet the 44px target, connected=${connected}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/e2e/layout/index.html?header" + (connected ? "&connected" : ""));
    const header = page.getByRole("banner");
    await expect(header.getByRole("button", { name: SHELL.openMenu })).toBeVisible();
    for (const control of await header.locator("a:visible, button:visible").all()) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      const name = await control.getAttribute("aria-label") || await control.innerText();
      expect.soft(box!.height, name).toBeGreaterThanOrEqual(44);
      expect.soft(box!.width, name).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
}

for (const [width, size] of [[320, 100], [320, 200], [768, 100], [1280, 100]]) {
  test(`wallet menu stays on screen and closes with Escape at ${width}px and ${size}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/e2e/layout/index.html?header&connected&text=${size}`);
    const wallet = page.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
    await wallet.press("Enter");
    await expect(wallet).toHaveAttribute("aria-expanded", "true");
    for (const name of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
      await page.keyboard.press("Tab");
      const item = page.getByRole("button", { name, exact: true });
      await expect(item).toBeFocused();
      const focus = await item.evaluate(button => {
        const style = getComputedStyle(button);
        const rect = button.getBoundingClientRect();
        const icon = button.querySelector("svg")!.getBoundingClientRect();
        return {
          width: parseFloat(style.outlineWidth),
          offset: parseFloat(style.outlineOffset),
          color: style.outlineColor,
          text: style.color,
          alignment: Math.abs(icon.y + icon.height / 2 - rect.y - rect.height / 2),
        };
      });
      expect.soft(focus.width).toBeGreaterThanOrEqual(2);
      expect.soft(focus.offset).toBeLessThanOrEqual(-focus.width);
      expect.soft(focus.color).toBe(focus.text);
      expect.soft(focus.alignment).toBeLessThanOrEqual(1);
      await expect.soft(item).toBeInViewport({ ratio: 1, timeout: 600 });
    }
    await page.keyboard.press("Escape");
    await expect(wallet).toHaveAttribute("aria-expanded", "false", { timeout: 750 });
    await expect(wallet).toBeFocused();
  });
}

for (const width of [320, 1280]) {
  test(`wallet disclosure follows ordinary Tab navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/e2e/layout/index.html?connected&text=100");
    const header = page.getByRole("banner");
    const name = new RegExp("^" + SHELL.wallet(""));
    const wallet = header.getByRole("button", { name });
    await expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect.soft(await wallet.getAttribute("aria-haspopup")).toBeNull();
    await wallet.press("Space");
    await expect(wallet).toBeFocused();
    await expect(wallet).toHaveAttribute("aria-expanded", "true");
    const group = header.getByRole("group", { name });
    await expect.soft(group).toBeVisible({ timeout: 500 });
    expect.soft(await wallet.evaluate(button => {
      const target = document.getElementById(button.getAttribute("aria-controls") ?? "");
      return target?.getAttribute("role");
    })).toBe("group");
    for (const label of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
      await page.keyboard.press("Tab");
      await expect(header.getByRole("button", { name: label, exact: true })).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(wallet).toHaveAttribute("aria-expanded", "false");
    if (width === 320) await expect(header.getByRole("button", { name: SHELL.openMenu })).toBeFocused();
    else await expect(page.getByRole("main").getByRole("combobox").first()).toBeFocused();
    await wallet.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(wallet).toBeFocused();
    await expect(wallet).toHaveAttribute("aria-expanded", "false");
    await wallet.click();
    await expect(wallet).toHaveAttribute("aria-expanded", "true");
    await page.mouse.click(8, 650);
    await expect(wallet).toHaveAttribute("aria-expanded", "false");
    await expect.soft(wallet).toBeFocused({ timeout: 500 });
    await expect(group).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("combobox").first()).toBeVisible();
  });
}
