import { expect, test } from "@playwright/test";
import { BRAND } from "../../src/config/brand";
import { ADD_FUNDS } from "../../src/copy/addFunds";
import { TERMS } from "../../src/copy/terms";
import { WALLET } from "../../src/lib/routes/wallet";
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

for (const theme of ["light", "dark"]) {
  for (const [width, size, height = 720] of [
    [768, 200, 360], [768, 400, 540], [320, 200], [320, 400], [767, 400], [768, 250], [768, 400], [1023, 200],
    [1024, 400], [1280, 100], [1280, 200], [1280, 250], [1280, 400],
  ]) {
    test(`Trade header keeps wallet and funding actions reachable in ${theme} at ${width}x${height}px with ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?connected&text=${size}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      const header = page.getByRole("banner");
      const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
      const add = header.getByRole("button", { name: SHELL.addFunds, exact: true });
      if (width >= 768) {
        await expect(header.getByRole("link", { name: TERMS.funds, exact: true })).toHaveAttribute("href", WALLET.root);
      } else {
        await expect(header.getByRole("button", { name: SHELL.openMenu })).toBeVisible();
      }
      // Check the header separately from the order book below it.
      const metrics = await header.evaluate(el => {
        const actions = Array.from(el.querySelectorAll("a, button")).filter(a => a.getClientRects().length);
        const rects = actions.map(a => a.getBoundingClientRect());
        return {
          fits: actions.every((a, i) => rects[i].left >= 0 && rects[i].right <= innerWidth &&
            a.scrollWidth <= a.clientWidth + 1 && a.scrollHeight <= a.clientHeight + 1),
          targets: rects.every(r => r.width >= 44 && r.height >= 44),
          separate: rects.every((a, i) => rects.slice(i + 1).every(b =>
            a.right <= b.left || a.left >= b.right || a.top >= b.bottom || a.bottom <= b.top)),
          room: el.getBoundingClientRect().height < innerHeight,
        };
      });
      expect.soft(metrics).toEqual({ fits: true, targets: true, separate: true, room: true });
      await wallet.press("Enter");
      await expect(wallet).toHaveAttribute("aria-expanded", "true");
      for (const name of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
        await page.keyboard.press("Tab");
        const action = header.getByRole("button", { name, exact: true });
        await expect(action).toBeFocused();
        expect.soft(await action.evaluate(el => {
          const r = el.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
            [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        }), name).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(wallet).toBeFocused();
      await expect(wallet).toHaveAttribute("aria-expanded", "false");
      if (width < 1024) {
        await expect(add).toBeHidden();
      } else {
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Shift+Tab");
        await expect(add).toBeFocused();
        expect.soft(await add.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13 * size / 100);
        await expect(add).toBeInViewport({ ratio: 1 });
        await page.keyboard.press("Enter");
        await expect(main.getByRole("heading", { name: ADD_FUNDS.title, exact: true })).toBeVisible();
        await expect(main.getByRole("button", { name: ADD_FUNDS.copyAddress })).toBeVisible();
      }
    });
  }
}

for (const [width, size] of [[320, 400], [768, 200], [1024, 250], [1280, 400]]) {
  for (const connected of [false, true]) {
    test(`Markets header keeps Notices in view at ${width}px with ${size}% text, connected=${connected}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(`/e2e/layout/index.html?marketsList&text=${size}${connected ? "&connected&unreadNotices" : ""}`);
      const header = page.getByRole("banner");
      const bell = header.getByRole("button", { name: connected ? SHELL.noticesUnread(3) : SHELL.noticesRead });
      await page.evaluate(() => document.fonts.ready);
      if (connected) {
        const count = bell.getByText("3", { exact: true });
        const badge = (await count.boundingBox())!;
        const icon = (await bell.locator("svg").boundingBox())!;
        expect.soft(badge.x >= icon.x + icon.width || badge.y + badge.height <= icon.y).toBe(true);
        expect.soft(await count.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12 * size / 100);
        expect.soft(badge.y >= 0 && badge.x + badge.width <= width).toBe(true);
      }
      await bell.press("Enter");
      const panel = page.getByRole("dialog", { name: SHELL.notices });
      const close = panel.getByRole("button", { name: SHELL.closeNotices });
      await expect(panel).toBeVisible();
      const fits = await panel.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight &&
          el.scrollWidth <= el.clientWidth + 1;
      });
      expect.soft(fits).toBe(true);
      if (connected) {
        const entries = panel.getByRole("listitem");
        await expect(entries).toHaveCount(3);
        expect.soft(await entries.evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth + 1 &&
          Array.from(row.querySelectorAll("span")).every(span => span.scrollWidth <= span.clientWidth + 1)))).toBe(true);
      } else {
        await expect(panel.getByText(SHELL.noNotices)).toBeVisible();
      }
      await expect.soft(close).toBeFocused({ timeout: 500 });
      await page.keyboard.press("Escape");
      await expect.soft(panel).toHaveCount(0, { timeout: 500 });
      await expect(bell).toBeFocused();
    });
  }
}

test.describe("grouped notices", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 1280]) {
      for (const size of [100, 200, 400]) {
        test(`notice details and actions scale in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
          await page.setViewportSize({ width, height: 720 });
          await page.goto(`/e2e/layout/index.html?marketsList&groupedNotices&text=${size}`);
          await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
          const bell = page.getByRole("button", { name: SHELL.noticesUnread(1) });
          const panel = page.getByRole("dialog", { name: SHELL.notices });
          const close = panel.getByRole("button", { name: SHELL.closeNotices });
          await bell.press("Enter");
          await expect(close).toBeFocused();
          const rows = panel.getByRole("listitem");
          await expect(rows).toHaveCount(2);
          const current = rows.filter({ hasText: "Order filled" });
          const read = rows.filter({ hasText: "Older notice" });
          const title = current.getByText("Order filled", { exact: true });
          await page.evaluate(() => document.fonts.ready);
          const lineCount = await title.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getClientRects().length;
          });
          // Each word fits on the phone when the count can move below the message.
          expect.soft(lineCount).toBeLessThanOrEqual(2);
          await expect(read).not.toContainText(SHELL.noticeJustNow);
          await expect(read.getByRole("button", { name: SHELL.readNotice })).toHaveCount(0);
          const view = current.getByRole("link", { name: SHELL.openNotice });
          await expect(view).toHaveAttribute("href", "/wallet/activity");
          const mark = current.getByRole("button", { name: SHELL.readNotice });
          await expect.soft(view).toHaveAccessibleName(SHELL.noticeAction(SHELL.openNotice, "Order filled", 1, 2), { timeout: 500 });
          await expect.soft(mark).toHaveAccessibleName(SHELL.noticeAction(SHELL.readNotice, "Order filled", 1, 2), { timeout: 500 });
          const clear = panel.getByRole("button", { name: SHELL.clearNotices });
          for (const part of [bell.getByText("1"), current.getByText("x2"), current.getByText(SHELL.noticeJustNow),
            current.getByText(/0\.5 PDEX/), view, mark, clear]) {
            const metrics = await part.evaluate(el => ({
              size: parseFloat(getComputedStyle(el).fontSize), overflow: el.scrollWidth - el.clientWidth,
            }));
            expect.soft(metrics.size).toBeGreaterThanOrEqual(12 * size / 100);
            expect.soft(metrics.overflow).toBeLessThanOrEqual(1);
          }
          expect.soft(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          for (const action of [view, mark, current.getByRole("button", { name: SHELL.noticeAction(SHELL.dismissNotice, "Order filled", 1, 2), exact: true }),
            read.getByRole("button"), clear]) {
            await page.keyboard.press("Tab");
            await expect(action).toBeFocused();
            await expect.soft(action).toBeInViewport({ ratio: 0.99, timeout: 500 });
            const box = (await action.boundingBox())!;
            expect.soft(Math.min(box.height, box.width)).toBeGreaterThanOrEqual(44);
          }
          await page.keyboard.press("Escape");
          await expect(bell).toBeFocused();
          await bell.tap();
          await expect(rows).toHaveCount(2);
          await expect(mark).toBeVisible();
          await close.tap();
          await expect(panel).toHaveCount(0);
          await expect(bell).toBeVisible();
          expect(await page.locator("html").getAttribute("data-notice-action")).toBeNull();
          await page.goto(`/e2e/layout/index.html?marketsList&text=${size}`);
          await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
          const emptyBell = page.getByRole("button", { name: SHELL.noticesRead });
          await emptyBell.tap();
          await expect(panel.getByText(SHELL.noNotices)).toBeVisible();
          await expect(clear).toHaveCount(0);
          await expect(close).toBeFocused();
          await page.keyboard.press("Escape");
          await expect(emptyBell).toBeFocused();
        });
      }
    }
  }
});

for (const theme of ["light", "dark"]) {
  test(`Wallet disclosure keeps each word readable at 320px with 400% text in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/e2e/layout/index.html?connected&text=400");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const header = page.getByRole("banner");
    const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
    await wallet.press("Enter");
    await expect(wallet).toHaveAttribute("aria-expanded", "true");
    await page.evaluate(() => document.fonts.ready);
    for (const name of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
      await page.keyboard.press("Tab");
      const item = header.getByRole("button", { name, exact: true });
      await expect(item).toBeFocused();
      const layout = await item.evaluate(async el => {
        await new Promise(requestAnimationFrame);
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        const lines = new Map<number, string>();
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement?.closest("svg")) continue;
          const text = node.textContent ?? "";
          for (let i = 0; i < text.length; i++) {
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const y = Math.round(range.getBoundingClientRect().top);
            lines.set(y, (lines.get(y) ?? "") + text[i]);
          }
        }
        return {
          words: Array.from(lines.values()).join(" ").trim().split(/\s+/),
          font: parseFloat(style.fontSize),
          target: Math.min(box.width, box.height),
          fits: el.scrollWidth <= el.clientWidth + 1 && box.left >= 0 && box.right <= innerWidth &&
            [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y))),
          focus: style.outlineStyle === "solid" && parseFloat(style.outlineWidth) >= 2 &&
            parseFloat(style.outlineOffset) <= -parseFloat(style.outlineWidth),
        };
      });
      expect.soft(layout.words, name + " keeps words together").toEqual(name.split(" "));
      expect.soft(layout.font).toBeGreaterThanOrEqual(56);
      expect.soft(layout.target).toBeGreaterThanOrEqual(44);
      expect.soft(layout.fits && layout.focus, name + " focus in view").toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(wallet).toHaveAttribute("aria-expanded", "false");
    await expect(wallet).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, height, size] of [
    [320, 720, 100], [320, 720, 200], [320, 360, 400], [375, 540, 400],
    [768, 360, 200], [768, 360, 400], [768, 492, 400], [768, 540, 400], [1280, 320, 400], [1280, 720, 100], [1280, 720, 200], [1280, 720, 400],
  ]) {
    test(`Wallet disclosure keeps each action clear in ${theme} at ${width}x${height}px and ${size}%`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?connected&text=${size}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const header = page.getByRole("banner");
      const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
      await wallet.press("Space");
      await expect(wallet).toHaveAttribute("aria-expanded", "true");
      await page.evaluate(() => document.fonts.ready);
      for (const name of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
        await page.keyboard.press("Tab");
        const item = header.getByRole("button", { name, exact: true });
        await expect(item).toBeFocused();
        const paint = await item.evaluate(async el => {
          await new Promise(requestAnimationFrame);
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const range = document.createRange();
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const rows = new Set<number>();
          let clear = true;
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.textContent?.trim() || node.parentElement?.closest("svg")) continue;
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) {
              rows.add(Math.round(r.top));
              clear &&= r.left >= box.left + 4 && r.right <= box.right - 4;
            }
          }
          return {
            lines: rows.size,
            clear: clear && el.scrollWidth <= el.clientWidth + 1 && box.left >= 0 && box.right <= innerWidth,
            font: parseFloat(style.fontSize),
            target: Math.min(box.height, box.width),
            focus: style.outlineStyle === "solid" && parseFloat(style.outlineWidth) >= 2 &&
              parseFloat(style.outlineOffset) <= -parseFloat(style.outlineWidth) &&
              [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y))),
          };
        });
        expect.soft(paint.lines, name + " on one line").toBe(1);
        expect.soft(paint.clear && paint.focus, name + " fully visible").toBe(true);
        expect.soft(paint.font).toBeGreaterThanOrEqual(14 * size / 100);
        expect.soft(paint.target).toBeGreaterThanOrEqual(44);
      }
      await page.keyboard.press("Shift+Tab");
      await expect(header.getByRole("button", { name: SHELL.settings, exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(wallet).toBeFocused();
      await expect(wallet).toHaveAttribute("aria-expanded", "false");
    });
  }
}

test("Wallet disclosure uses the available width on a fractional phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 750 });
  const path = "/e2e/layout/index.html?connected&text=400";
  await page.goto(path);
  await page.evaluate(src => {
    const frame = document.createElement("iframe");
    frame.src = src;
    frame.style.cssText = "position:fixed;inset:0;width:767.5px;height:720px;border:0";
    document.body.append(frame);
  }, path);
  const frame = page.frameLocator("iframe");
  const wallet = frame.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
  await wallet.press("Enter");
  const menu = frame.getByRole("banner").getByRole("group");
  await expect(menu).toBeVisible();
  const within = await menu.evaluate(el => {
    const box = el.getBoundingClientRect();
    const parent = el.closest("header")!.getBoundingClientRect();
    return box.left >= parent.left && box.right <= parent.right;
  });
  expect(within).toBe(true);
});

test("Wallet disclosure uses the available width beside a reserved scrollbar", async ({ page }) => {
  await page.setViewportSize({ width: 335, height: 720 });
  await page.goto("/e2e/layout/index.html?connected&text=400");
  // Reserve the same space as a classic scrollbar on overlay-scrollbar systems.
  await page.addStyleTag({ content: "header { width: calc(100vw - 15px); }" });
  const header = page.getByRole("banner");
  const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
  await wallet.press("Enter");
  const menu = header.getByRole("group");
  await expect(menu).toBeVisible();
  const bounds = (await menu.boundingBox())!;
  expect.soft(bounds.x).toBeGreaterThanOrEqual(0);
  expect.soft(bounds.x + bounds.width).toBeLessThanOrEqual(320);
  await page.evaluate(() => document.fonts.ready);
  for (const name of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
    await page.keyboard.press("Tab");
    const action = header.getByRole("button", { name, exact: true });
    await expect(action).toBeFocused();
    await expect.soft(action).toBeInViewport({ ratio: 1, timeout: 500 });
  }
  await page.keyboard.press("Escape");
  await expect(wallet).toBeFocused();
});

test("Wallet disclosure stays clear of the opener when the enlarged header wraps", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 720 });
  await page.goto("/e2e/layout/index.html?connected&text=400");
  await page.evaluate(() => document.fonts.ready);
  const header = page.getByRole("banner");
  const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
  await wallet.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const settings = header.getByRole("button", { name: SHELL.settings, exact: true });
  for (const height of [720, 360, 720]) {
    await page.setViewportSize({ width: 768, height });
    await expect(settings).toBeFocused();
    const view = await wallet.evaluate(async button => {
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const menu = document.getElementById(button.getAttribute("aria-controls")!)!.getBoundingClientRect();
      const opener = button.getBoundingClientRect();
      const active = document.activeElement!.getBoundingClientRect();
      return {
        clear: menu.bottom <= opener.top || menu.top >= opener.bottom,
        inside: menu.top >= 0 && menu.bottom <= innerHeight,
        focused: active.top >= menu.top && active.bottom <= menu.bottom,
      };
    });
    expect.soft(view, "after resizing to " + height).toEqual({ clear: true, inside: true, focused: true });
  }
  await page.keyboard.press("Escape");
  await expect(wallet).toBeFocused();
});

for (const [width, height] of [[320, 360], [375, 540]]) {
  test(`Wallet disclosure shows all three actions together at ${width}x${height}px with quadruple text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/e2e/layout/index.html?connected&text=400");
    const header = page.getByRole("banner");
    const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
    await page.evaluate(() => document.fonts.ready);
    await wallet.click();
    const menu = header.getByRole("group");
    await expect(menu).toBeVisible();
    for (const name of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
      const item = header.getByRole("button", { name, exact: true });
      expect.soft(await item.evaluate(el => {
        const box = el.getBoundingClientRect();
        return [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
      }), name).toBe(true);
    }
    expect.soft(await menu.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, height, size] of [
    [320, 240, 400], [320, 280, 400], [320, 360, 400], [375, 280, 400], [375, 540, 400], [768, 492, 400],
    [1280, 320, 100], [1280, 320, 200],
    [1280, 320, 400], [1280, 720, 100], [1280, 720, 200], [1280, 720, 400],
  ]) {
    test(`Wallet disclosure indicates hidden actions in ${theme} at ${width}x${height}px and ${size}%`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?connected&text=${size}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.addStyleTag({ content: "header * { scrollbar-width: none !important; }" });
      const header = page.getByRole("banner");
      const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
      const menu = header.getByRole("group");
      await wallet.press("Enter");
      await expect(menu).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const check = async () => {
        const view = await menu.evaluate(async el => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          const box = el.getBoundingClientRect();
          const buttons = el.querySelectorAll("button");
          const first = buttons[0].getBoundingClientRect();
          const last = buttons[buttons.length - 1].getBoundingClientRect();
          const visible = (direction: string) => {
            const cue = el.querySelector<HTMLElement>(`[data-wallet-more="${direction}"]`);
            if (!cue || !cue.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
            const r = cue.getBoundingClientRect();
            for (const button of buttons) {
              const range = document.createRange();
              range.selectNodeContents(button);
              for (const label of range.getClientRects()) {
                if (r.left < label.right && r.right > label.left && r.top < label.bottom && r.bottom > label.top) return false;
              }
            }
            return r.width >= 12 && r.height >= 12 && r.left >= box.left && r.right <= box.right &&
              r.top >= box.top && r.bottom <= box.bottom;
          };
          return {
            shown: { up: visible("up"), down: visible("down") },
            clipped: {
              up: first.top < box.top + el.clientTop - 1,
              down: last.bottom > box.top + el.clientTop + el.clientHeight + 1,
            },
          };
        });
        expect.soft(view.shown, "only point toward hidden wallet actions").toEqual(view.clipped);
      };
      await check();
      for (const label of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
        await page.keyboard.press("Tab");
        await expect(menu.getByRole("button", { name: label, exact: true })).toBeFocused();
        await check();
      }
      await page.keyboard.press("Shift+Tab");
      await expect(menu.getByRole("button", { name: SHELL.settings, exact: true })).toBeFocused();
      await check();
      for (const end of [true, false]) {
        await menu.evaluate((el, bottom) => el.scrollTop = bottom ? el.scrollHeight : 0, end);
        await check();
      }
      await page.keyboard.press("Escape");
      await expect(wallet).toBeFocused();
      await expect(wallet).toHaveAttribute("aria-expanded", "false");
    });
  }
}

test("Wallet disclosure indicates hidden actions after resize without activating Disconnect", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/e2e/layout/index.html?connected&text=400");
  const header = page.getByRole("banner");
  const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
  await wallet.press("Enter");
  const menu = header.getByRole("group");
  const more = menu.locator("[data-wallet-more]");
  await page.evaluate(() => document.fonts.ready);
  await expect(menu).toBeVisible();
  await expect(more).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 320 });
  const down = menu.locator('[data-wallet-more="down"]');
  await expect(down).toBeVisible({ timeout: 1000 });
  // Put Disconnect directly behind the lower cue. A click there must not reach the action.
  await menu.evaluate(el => el.scrollTop = el.scrollHeight - el.clientHeight - 24);
  await expect(menu.locator('[data-wallet-more="up"]')).toBeVisible();
  await down.click();
  await expect(wallet).toHaveAttribute("aria-expanded", "true");
  await expect(wallet).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(more).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(wallet).toBeFocused();
  await expect(menu).toHaveCount(0);
});

for (const height of [280, 360]) {
  test(`Wallet disclosure indicates hidden actions without oscillating beside a scrollbar at 320x${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height });
    await page.goto("/e2e/layout/index.html?connected&text=400");
    await page.addStyleTag({ content: "header { width: calc(100vw - 15px); }" });
    const header = page.getByRole("banner");
    const wallet = header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
    await wallet.press("Enter");
    const menu = header.getByRole("group");
    await expect(menu).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const end of [false, true]) {
      const frames = await menu.evaluate(async (el, bottom) => {
        el.scrollTop = bottom ? el.scrollHeight : 0;
        const views = new Set<string>();
        for (let i = 0; i < 10; i++) {
          await new Promise(requestAnimationFrame);
          if (i < 2) continue;
          const box = el.getBoundingClientRect();
          const cue = el.querySelector("[data-wallet-more]");
          const range = document.createRange();
          const buttons = el.querySelectorAll("button");
          range.selectNodeContents(buttons[bottom ? 0 : buttons.length - 1]);
          const label = range.getBoundingClientRect();
          views.add(JSON.stringify({
            width: box.width, height: box.height,
            fits: box.left >= 0 && box.right <= 305 && el.scrollWidth === el.clientWidth,
            direction: cue?.getAttribute("data-wallet-more") ?? "none",
            clear: !cue || cue.getBoundingClientRect().left >= label.right,
          }));
        }
        return [...views].map(view => JSON.parse(view));
      }, end);
      expect.soft(frames).toHaveLength(1);
      expect.soft(frames[0]).toMatchObject({
        fits: true, clear: true, direction: height === 360 ? "none" : end ? "up" : "down",
      });
    }
    await page.keyboard.press("Escape");
    await expect(wallet).toBeFocused();
  });
}

for (const size of [100, 200]) {
  test(`Wallet disclosure keeps its phone spacing when all actions fit at 320x280 and ${size}%`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 280 });
    await page.goto(`/e2e/layout/index.html?connected&text=${size}`);
    const header = page.getByRole("banner");
    await header.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) }).press("Enter");
    const menu = header.getByRole("group");
    await expect(menu).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const box = (await menu.boundingBox())!;
    expect.soft(box.x + box.width).toBe(320 - (size === 100 ? 16 : 8));
    expect.soft(await menu.getByRole("button").first().evaluate(el => getComputedStyle(el).paddingLeft)).toBe("16px");
    expect(await menu.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    await expect(menu.locator("[data-wallet-more]")).toHaveCount(0);
  });
}
