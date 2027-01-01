import { expect, test, type Locator } from "@playwright/test";
import { HISTORY } from "../../src/copy/history";
import { ORDER_OPTIONS as O } from "../../src/copy/orderOptions";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

async function focusDuration(control: Locator) {
  await control.focus();
  await control.press("Shift+Tab");
  await control.page().keyboard.press("Tab");
  await expect(control).toBeFocused();
  const focus = await control.evaluate(node => {
    const surface = getComputedStyle(node).opacity === "0" ? node.parentElement! : node;
    const style = getComputedStyle(surface);
    const box = surface.getBoundingClientRect();
    return {
      ring: style.outlineStyle === "solid" && parseFloat(style.outlineWidth) >= 2 &&
        style.outlineColor !== "rgba(0, 0, 0, 0)",
      fits: box.top >= 4 && box.bottom <= innerHeight - 4 && box.left >= 4 && box.right <= innerWidth - 4,
      clear: [box.top + 2, box.bottom - 2].every(y => document.elementFromPoint(box.x + box.width / 2, y) === node),
    };
  });
  expect.soft(focus).toEqual({ ring: true, fits: true, clear: true });
}

async function checkDuration(control: Locator, duration: keyof typeof O.tifs) {
  await expect(control).toHaveValue(duration);
  await expect(control).toHaveAccessibleDescription(O.tifHelp[duration]);
  // Measure the painted words, not just the width of the closed select.
  const label = control.locator("xpath=ancestor::label").getByText(O.tifs[duration], { exact: true });
  const painted = label.and(control.page().locator("span"));
  if (!await painted.count()) {
    await expect(control).not.toHaveCSS("opacity", "0");
    // A closed native menu needs room for the selected words, padding and arrow.
    const natural = await control.evaluate((select: HTMLSelectElement) => {
      const copy = select.cloneNode(true) as HTMLSelectElement;
      Array.from(copy.options).forEach(option => { if (option.value !== select.value) option.remove(); });
      copy.style.cssText = "position:fixed;visibility:hidden;width:max-content;max-width:none";
      select.parentElement!.append(copy);
      const width = copy.clientWidth;
      copy.remove();
      return { width, available: select.clientWidth };
    });
    expect(natural.available, "show the complete native choice").toBeGreaterThanOrEqual(natural.width);
    return;
  }
  await expect(painted).toBeVisible();
  const bounds = await control.evaluate((select, words) => {
    const box = select.getBoundingClientRect();
    const style = getComputedStyle(words);
    const arrow = getComputedStyle(words.nextElementSibling!);
    const range = document.createRange();
    range.selectNodeContents(words);
    const lines = Array.from(range.getClientRects());
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return {
      size: Math.min(box.width, box.height),
      fits: box.left >= 0 && box.right <= innerWidth && words.scrollWidth <= words.clientWidth + 1 &&
        words.scrollHeight <= words.clientHeight + 1 && lines.length > 0 && lines.every(line =>
          line.left >= box.left - 1 && line.right <= box.right + 1 && line.top >= box.top - 1 && line.bottom <= box.bottom + 1),
      visible: style.visibility === "visible" && parseFloat(style.opacity) > 0 &&
        parseFloat(style.fontSize) >= parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.75,
      indicator: arrow.borderBottomColor === style.color && arrow.borderRightColor === style.color &&
        parseFloat(arrow.borderBottomWidth) >= 2 && parseFloat(arrow.borderRightWidth) >= 2,
      reachable: hit === select || select.contains(hit),
    };
  }, await painted.elementHandle());
  expect(bounds.size).toBeGreaterThanOrEqual(44);
  expect(bounds.fits).toBe(true);
  expect(bounds.visible).toBe(true);
  expect(bounds.reachable).toBe(true);
  expect.soft(bounds.indicator, "show the menu arrow in the same ink as the choice").toBe(true);
}

for (const theme of ["dark", "light"]) {
  for (const text of [100, 200]) {
    test(`Advanced duration choices stay readable on desktop and phone in ${theme} with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(`/e2e/layout/index.html?connected&text=${text}`);
      await page.evaluate(value => document.documentElement.setAttribute("data-theme", value), theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const form = (name: string) => main.getByRole("group", { name, exact: true });
      const duration = (name: string) => form(name).getByRole("combobox", { name: O.tif });
      const amount = (name: string) => form(name).getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      const buy = duration(TERMINAL.buyForm);
      const sell = duration(TERMINAL.sellForm);
      await amount(TERMINAL.buyForm).fill("1");
      await amount(TERMINAL.sellForm).fill("2");
      await buy.evaluate(control => control.scrollIntoView({ block: "center" }));
      await focusDuration(buy);
      await checkDuration(buy, "gtc");
      for (const choice of ["fok", "ioc"] as const) {
        await buy.selectOption(choice);
        await buy.evaluate(control => control.scrollIntoView({ block: "center" }));
        await checkDuration(buy, choice);
      }
      await sell.evaluate(control => control.scrollIntoView({ block: "center" }));
      await checkDuration(sell, "gtc");
      await sell.selectOption("ioc");
      await checkDuration(sell, "ioc");
      await sell.click();
      await page.keyboard.press("Escape");
      await sell.focus();
      await page.keyboard.type(O.tifs.fok.split(" ").slice(0, 2).join(" "));
      await expect(sell).toHaveValue("fok", { timeout: 1200 });
      await expect(sell).toBeFocused();
      await checkDuration(sell, "fok");
      await page.setViewportSize({ width: 320, height: 720 });
      await expect(buy).toHaveCount(0);
      for (const choice of ["fok", "gtc", "ioc"] as const) {
        if (choice !== "fok") await sell.selectOption(choice);
        await sell.evaluate(control => control.scrollIntoView({ block: "center" }));
        await focusDuration(sell);
        await checkDuration(sell, choice);
        await expect(amount(TERMINAL.sellForm)).toHaveValue("2");
      }
      await form(TERMINAL.sellForm).getByRole("button", { name: SIMPLE_TRADE.buy, exact: true }).click();
      await expect(buy).toHaveValue("ioc");
      for (const choice of ["gtc", "fok", "ioc"] as const) {
        await buy.selectOption(choice);
        await buy.evaluate(control => control.scrollIntoView({ block: "center" }));
        await focusDuration(buy);
        await checkDuration(buy, choice);
        await expect(amount(TERMINAL.buyForm)).toHaveValue("1");
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await expect(buy).toHaveValue("ioc");
      await expect(sell).toHaveValue("ioc");
      await expect(amount(TERMINAL.buyForm)).toHaveValue("1");
      await expect(amount(TERMINAL.sellForm)).toHaveValue("2");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
}

function splitWords(el: Element) {
  const range = document.createRange();
  const split: string[] = [];
  for (const match of el.textContent!.matchAll(/\S+/g)) {
    range.setStart(el.firstChild!, match.index);
    range.setEnd(el.firstChild!, match.index + match[0].length);
    if (new Set(Array.from(range.getClientRects(), rect => Math.round(rect.top))).size > 1) split.push(match[0]);
  }
  return split;
}

test.describe("Advanced duration words", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    for (const side of ["buy", "sell"] as const) {
      test(`stay intact for ${side} in ${theme} as the draft reflows`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.goto("/e2e/layout/index.html?connected");
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
        const form = main.getByRole("group", { name: side === "buy" ? TERMINAL.buyForm : TERMINAL.sellForm });
        const control = form.getByRole("combobox", { name: O.tif });
        const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
        // Reserve the sticky phone navigation missing from the layout fixture.
        await main.evaluate(el => {
          const bar = document.createElement("nav");
          bar.className = "md:hidden";
          bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
          el.after(bar);
        });
        await price.fill("2.50");
        await amount.fill("3.10");
        await page.evaluate(() => document.fonts.ready);
        for (const width of [1024, 320, 375, 768, 1280]) {
          await page.setViewportSize({ width, height: 720 });
          for (const size of [100, 200, 400]) {
            await page.evaluate(value => document.documentElement.style.fontSize = value + "%", size);
            await expect(control.getByRole("option")).toHaveText([O.tifs.gtc, O.tifs.ioc, O.tifs.fok]);
            for (const choice of ["gtc", "ioc", "fok"] as const) {
              await control.selectOption(choice);
              await control.evaluate(el => el.scrollIntoView({ block: "center" }));
              await focusDuration(control);
              await checkDuration(control, choice);
              const label = control.locator("xpath=ancestor::label").getByText(O.tifs[choice], { exact: true }).and(page.locator("span"));
              const layout = await label.evaluate(el => {
                const arrow = el.nextElementSibling!.getBoundingClientRect();
                return { clear: el.getBoundingClientRect().right <= arrow.left, fits: document.documentElement.scrollWidth <= innerWidth };
              });
              const context = `${width}px ${size}% ${choice}`;
              expect.soft(layout, context).toEqual({ clear: true, fits: true });
              expect.soft(await label.evaluate(splitWords), context).toEqual([]);
              const help = form.getByText(O.tifHelp[choice], { exact: true });
              await expect(help).toBeVisible();
              expect.soft(await help.evaluate(splitWords), context + " explanation").toEqual([]);
              if (width === 320 && size === 400) {
                await control.tap();
                await page.keyboard.press("Escape");
                await expect(control).toBeFocused();
                await expect(control).toHaveValue(choice);
                // Check the restored page after the native picker has closed.
                await page.evaluate(() => new Promise(requestAnimationFrame));
                await checkDuration(control, choice);
              }
              await expect(form.getByRole("checkbox", { name: O.postOnly })).toBeEnabled({ enabled: choice === "gtc" });
              await expect(form.getByRole("combobox", { name: O.expires })).toBeEnabled({ enabled: choice === "gtc" });
            }
            await expect(price).toHaveValue("2.50");
            await expect(amount).toHaveValue("3.10");
            await expect(page.getByRole("dialog")).toHaveCount(0);
          }
        }
      });
    }
  }
});

for (const name of [TERMINAL.buyForm, TERMINAL.sellForm]) {
  test(`Focused duration stays visible when the full price appears in ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/e2e/layout/index.html?connected&text=200");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const form = main.getByRole("group", { name, exact: true });
    const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const control = form.getByRole("combobox", { name: O.tif });
    const full = form.getByText(O.fullPrice, { exact: true });
    await page.evaluate(() => document.fonts.ready);
    await price.fill("2.50");
    await expect(full).toHaveCount(0);
    // Focus before the price field's ResizeObserver reports clipping.
    await control.evaluate(el => {
      document.documentElement.style.fontSize = "400%";
      el.focus();
      el.scrollIntoView({ block: "center" });
    });
    await expect(full).toBeVisible();
    await expect(price).toHaveAccessibleDescription(O.fullPrice + " 2.50 VQ");
    await expect(control).toBeFocused();
    const box = (await control.boundingBox())!;
    const header = (await page.getByRole("banner").boundingBox())!;
    expect.soft(box.y).toBeGreaterThanOrEqual(header.y + header.height + 5);
    expect.soft(box.y + box.height + 5).toBeLessThanOrEqual(720);
    await checkDuration(control, "gtc");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
