import { expect, test, type Page } from "@playwright/test";
import { contrast } from "../layout/contrast";
import { WALLET_DOWNLOADS, WALLET_NAMES } from "../../src/config/walletDownloads";
import { AMOUNT_INPUT } from "../../src/copy/amountInput";
import { FUNDS } from "../../src/copy/funds";
import { LIST_STATE } from "../../src/copy/listState";
import { WAITING_TRADES } from "../../src/copy/waitingTrades";
import { DEFAULTNOTIFICATIONNAME } from "../../src/core/providers/public/settings/constants";
import { HISTORY_TAB, historyLink } from "../../src/lib/routes/history";
import { readFile } from "node:fs/promises";
import { CHART_COPY } from "../../src/copy/chart";
import { RECENT_PRICES } from "../../src/copy/recentPrices";
import { ADVANCED_TERMS } from "../../src/copy/advancedTerms";
import { HISTORY } from "../../src/copy/history";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { SHELL } from "../../src/copy/shell";
import { TERMINAL } from "../../src/copy/terminal";
import { TRADE_VIEW } from "../../src/copy/tradeView";
import { PRICE_DRAFT } from "../../src/copy/priceDraft";
import { PRICED_ORDER } from "../../src/copy/pricedOrder";
import { TOUR } from "../../src/copy/tour";
import { CONNECT_WALLET, ORDER_OPTIONS, SIMPLE_TRADE, TERMS } from "../lib/words";

for (const [width, size, theme] of [[1280, 100, "dark"], [320, 100, "light"], [320, 200, "dark"]] as const) {
  test(`market notices leave the connection warning readable at ${width}px and ${size}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const warning = page.getByRole("alert").filter({ hasText: "No connection" });
    const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
    await expect(warning).toBeVisible();
    await expect(notice).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const band = (await warning.boundingBox())!;
    const message = (await notice.boundingBox())!;
    expect.soft(message.y).toBeGreaterThanOrEqual(band.y + band.height);
    expect.soft(message.x).toBeGreaterThanOrEqual(0);
    expect.soft(message.x + message.width).toBeLessThanOrEqual(width);
    expect.soft(message.y + message.height).toBeLessThanOrEqual(720);
    await expect(warning).toContainText(/waiting trades.*History/i);
    // Clicking Advanced may have scrolled the warning out of view at large text.
    await page.evaluate(() => window.scrollTo(0, 0));
    const connect = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet });
    await connect.focus();
    await expect(connect).toBeFocused();
    await expect.soft.poll(async () => {
      const band = (await warning.boundingBox())!;
      const button = (await connect.boundingBox())!;
      const box = (await notice.boundingBox())!;
      const close = (await notice.locator("[data-close-button]").boundingBox())!;
      return Math.min(box.y, close.y) >= band.y + band.height
        && box.y + box.height <= 720
        && (box.y >= button.y + button.height || box.y + box.height <= button.y);
    }, { timeout: 900 }).toBe(true);
    // A normal click must not have to wait for the notice to expire.
    if (size === 100) {
      const advanced = main.getByRole("button", { name: TERMS.advanced, exact: true });
      for (const action of [advanced, main.getByRole("combobox").first()]) {
        expect.soft(await action.evaluate(node => {
          const rect = node.getBoundingClientRect();
          return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        })).toBe(true);
      }
    }
    const close = notice.locator("[data-close-button]");
    await close.focus();
    await expect(close).toBeFocused();
    await close.press("Enter");
    await expect(notice).toHaveCount(0);
    await expect(warning).toBeVisible();
  });
}

for (const size of [100, 200]) {
  test(`market notices leave room for pointer and keyboard recovery at 320x640 and ${size}% text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const warning = page.getByRole("alert").filter({ hasText: "No connection" });
    const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
    const close = notice.locator("[data-close-button]");
    const connect = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet });
    const bar = page.getByRole("navigation", { name: "Main pages" });
    await expect(warning).toBeVisible();
    await expect(close).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
    });
    // A slide through the warning also covers it during entry or dismissal.
    expect.soft(await notice.evaluate(node => getComputedStyle(node).transitionProperty)).not.toMatch(/transform|all/);
    const clear = async () => {
      const box = (await notice.boundingBox())!;
      const band = (await warning.boundingBox())!;
      const top = (await connect.boundingBox())!;
      const bottom = (await bar.boundingBox())!;
      return box.y >= Math.max(0, band.y + band.height, top.y + top.height)
        && box.y + box.height <= Math.min(640, bottom.y);
    };
    await expect.soft.poll(clear, { timeout: 800 }).toBe(true);
    if (size === 200) {
      // A long warning must remain readable to the last line.
      await warning.focus();
      await expect.soft(warning).toBeFocused({ timeout: 300 });
      await page.keyboard.press("End");
      await expect.soft.poll(() => warning.evaluate(node =>
        node.scrollTop > 0 && node.scrollTop + node.clientHeight >= node.scrollHeight - 1
      ), { timeout: 600 }).toBe(true);
      await page.keyboard.press("Home");
    }
    await bar.getByRole("link", { name: "Trade" }).focus();
    await page.keyboard.press("Tab");
    await expect(bar.getByRole("link", { name: "Funds" })).toBeFocused();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.soft.poll(clear, { timeout: 600 }).toBe(true);
    await connect.focus();
    await expect.soft.poll(clear, { timeout: 600 }).toBe(true);
    const target = (await close.boundingBox())!;
    expect.soft(Math.min(target.height, target.width)).toBeGreaterThanOrEqual(44);
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
    await page.mouse.down();
    expect.soft((await close.boundingBox())!.y).toBeCloseTo(target.y, 0);
    // Inspect the removal frame itself, before the library unmounts the notice.
    await notice.evaluate((node, button) => {
      const top = node.getBoundingClientRect().top;
      const leaving = new MutationObserver(() => {
        if (node.getAttribute("data-removed") !== "true") return;
        const hit = document.elementFromPoint(button.x + button.width / 2, button.y + button.height / 2);
        document.documentElement.dataset.exitFrame = [
          node.getBoundingClientRect().top === top,
          !!hit?.closest("header button"),
          getComputedStyle(node).pointerEvents === "none",
        ].join(",");
        leaving.disconnect();
      });
      leaving.observe(node, { attributes: true, attributeFilter: ["data-removed"] });
    }, (await connect.boundingBox())!);
    await page.mouse.up();
    await expect.soft(page.locator("html")).toHaveAttribute("data-exit-frame", "true,true,true", { timeout: 800 });
    await expect(notice).toHaveCount(0, { timeout: 900 });
    await expect(warning).toBeVisible();
    await connect.click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, height, size] of [[1280, 720, 100], [1280, 720, 200], [320, 640, 100], [320, 640, 200]]) {
    test(`Advanced notices keep order context readable in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      const connect = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet });
      const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
      const close = notice.locator("[data-close-button]");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await expect(page.getByRole("alert").filter({ hasText: "No connection" })).toBeVisible();
      await expect(notice).toBeVisible();
      const sell = main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true });
      if (width === 320) await sell.press("Enter");
      const form = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      const amount = form.getByRole("textbox", { name: /Amount/ });
      await amount.fill("8");
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo(0, 0);
      });
      await connect.focus();
      await expect(connect).toBeFocused();

      // Check the actual rectangle while the notice is still there. Visibility
      // alone can pass even if the notice completely covers the order heading.
      const clear = async (target: typeof connect) => {
        const box = (await notice.boundingBox())!;
        const item = (await target.boundingBox())!;
        return item.y >= 0 && item.y + item.height <= height &&
          (item.x >= box.x + box.width || item.x + item.width <= box.x ||
           item.y >= box.y + box.height || item.y + item.height <= box.y);
      };
      const reminder = main.getByText(TRADE_VIEW.drafts, { exact: true });
      const intervals = main.getByRole("group", { name: CHART_COPY.interval });
      const targets = width === 320 ? [reminder, intervals, sell] : [
        main.getByRole("heading", { name: TERMINAL.buyForm }),
        main.getByRole("heading", { name: TERMINAL.sellForm }),
      ];
      for (const target of targets) {
        if (width === 320 && (size === 200 || target === sell))
          await target.evaluate(async node => {
            node.scrollIntoView({ block: "center" });
            // Measure the frame the user sees after the scroll listener ran.
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
          });
        await expect.soft.poll(() => clear(target), { timeout: 450, intervals: [40] }).toBe(true);
      }
      if (width === 1280) {
        // Moving down over the price or amount field would just hide another part of the order.
        const buy = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
        const box = (await notice.boundingBox())!;
        expect.soft(box.x + box.width).toBeLessThanOrEqual((await buy.boundingBox())!.x);
        await expect.soft.poll(() => clear(intervals), { timeout: 450, intervals: [40] }).toBe(true);
      }
      await expect(close).toBeVisible();
      if (theme === "light") await close.press("Enter");
      else {
        const box = (await close.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        expect((await close.boundingBox())!.y).toBeCloseTo(box.y, 0);
        // A new scroll while the pointer is held must not move the target.
        await page.evaluate(async () => {
          window.scrollTo(0, 0);
          await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        });
        expect((await close.boundingBox())!.y).toBeCloseTo(box.y, 0);
        await page.mouse.up();
      }
      await expect(notice).toHaveCount(0, { timeout: 900 });
      await expect(amount).toHaveValue("8");
      if (width === 320) await expect(sell).toHaveAttribute("aria-pressed", "true");
      else await expect(form.getByText(TERMINAL.active)).toBeVisible();
    });
  }
}

test("Advanced notices keep order context when the warning clears during dismissal", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const warning = page.getByRole("alert").filter({ hasText: "No connection" });
  const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
  const close = notice.locator("[data-close-button]");
  await expect(warning).toBeVisible();
  await close.hover();
  const before = (await close.boundingBox())!;
  await page.mouse.down();
  // Simulate the banner disappearing without contacting a venue.
  await warning.evaluate(async node => {
    node.setAttribute("hidden", "");
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(warning).toBeHidden();
  expect.soft(await close.boundingBox()).toEqual(before);
  await page.mouse.up();
  await expect(notice).toHaveCount(0, { timeout: 900 });
});

test("market list notices give a plain recovery step on Advanced", async ({ page }) => {
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
  await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const notices = page.locator("[data-sonner-toast]");
  await expect(notices.first()).toBeVisible();
  // The fixture supplies an earlier chart notice. Wait for the catalogue query's
  // own result after the automatic read retries, including a raw failure.
  await expect(notices.filter({ hasText: /GET \/v1\/markets|Market list did not load/i }).first())
    .toBeVisible({ timeout: 15000 });
  await expect(notices.filter({ hasText: /GET \/v1\/markets|Failed to fetch/i })).toHaveCount(0, { timeout: 500 });
  await expect(notices.filter({ hasText: "Market list did not load." }).first())
    .toContainText("Check your connection and retry the list.");
});

for (const side of ["Buy", "Sell"] as const) {
  test(`a ${side} draft survives a fresh wallet browser with the same market and units`, async ({ page, browser }) => {
    const exactAmount = "9007199254740993.000001";
    await page.goto("/trading/UnitVQ?view=simple");
    await page.getByRole("tab", { name: side, exact: true }).click();
    await page.getByRole("textbox").first().fill(exactAmount);
    await page.getByText("Move a draft to your wallet browser").click();
    const link = await page.getByRole("link", { name: /market link/i }).evaluate(el => (el as HTMLAnchorElement).href);
    expect(link).not.toContain(exactAmount);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save draft file" }).click();
    const path = await (await download).path();
    const contents = await readFile(path!);
    const destination = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const wallet = await destination.newPage();
      await wallet.goto(link);
      const amount = wallet.getByRole("textbox").first();
      await expect(amount).toHaveValue("");
      await wallet.getByText("Move a draft to your wallet browser").click();
      await wallet.getByLabel("Open draft file").setInputFiles({ name: "trade.json", mimeType: "application/json", buffer: contents });
      await expect(wallet.getByRole("button", { name: "Use this draft" })).toBeVisible();
      await expect(amount).toHaveValue("");
      await wallet.getByRole("button", { name: "Use this draft" }).click();
      await expect(amount).toHaveValue(exactAmount);
      await expect(wallet.getByRole("tab", { name: side, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(wallet.getByRole("textbox", { name: new RegExp(side === "Buy" ? "VQ" : "Unit", "i") })).toHaveValue(exactAmount);
      const draft = TRADE_VIEW.file;
      await wallet.getByLabel(draft.open).setInputFiles({ name: "trade.json", mimeType: "application/json", buffer: contents });
      const apply = wallet.getByRole("button", { name: draft.apply });
      await expect(apply).toBeVisible();
      for (const control of [
        wallet.getByText(draft.title), wallet.getByRole("link", { name: /market link/i }),
        wallet.getByRole("button", { name: draft.save }), wallet.getByLabel(draft.open), apply,
      ]) expect.soft((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect.soft(apply).toHaveAccessibleDescription(side === "Buy"
        ? draft.buy(exactAmount, "VQ", "Unit") : draft.sell(exactAmount, "Unit"), { timeout: 500 });
      await apply.press("Enter");
      await expect(wallet.getByText(draft.applied)).toBeFocused({ timeout: 1000 });
      await expect(amount).toHaveValue(exactAmount);
      await expect(wallet.getByRole("dialog")).toHaveCount(0);
      await expect(wallet).toHaveURL(link);
    } finally {
      await destination.close();
    }
  });
}

test("a keyboard visitor can choose a listed market on Home and enter Simple Buy", async ({ page }) => {
  await page.goto("/");
  const market = page.getByRole("combobox", { name: "Market" });
  await market.focus();
  await market.press("u");
  await expect(market).toHaveValue("native-local:7");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Buy Unit" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/trading\/native-local(?:%3A|:)7\?view=simple/i);
  await expect(page.getByRole("tab", { name: "Buy", exact: true })).toHaveAttribute("aria-selected", "true");
});

for (const theme of ["dark", "light"]) {
  for (const width of [320, 1279]) {
    test(`Advanced side switch follows price preference in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const green = theme === "dark" ? "rgb(12, 165, 100)" : "rgb(8, 127, 76)";
      const red = theme === "dark" ? "rgb(255, 77, 77)" : "rgb(164, 19, 19)";
      const label = theme === "dark" ? "rgb(6, 7, 10)" : "rgb(255, 255, 255)";
      await page.goto("/trading/UnitVQ?view=simple");
      for (const direction of ["greenup", "redup"]) {
        await page.evaluate(({ theme, direction }) => {
          localStorage.setItem("nova-theme", theme);
          localStorage.setItem("nova-updown", direction);
        }, { theme, direction });
        await page.goto("/trading/UnitVQ?view=simple");
        const main = page.getByRole("main");
        const advanced = main.getByRole("button", { name: TERMS.advanced, exact: true });
        await advanced.click();
        for (const mode of [advanced, main.getByRole("button", { name: TERMS.simple, exact: true })]) {
          const motion = await mode.evaluate(el => {
            const css = getComputedStyle(el);
            return css.transitionDuration === "0s" ? "none" : css.transitionProperty;
          });
          expect.soft(motion).not.toMatch(/(^|, )(all|color|background-color)(,|$)/);
        }
        const buy = main.getByRole("button", { name: SIMPLE_TRADE.buy, exact: true });
        const sell = main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true });
        await buy.focus();
        for (const side of [sell, buy]) {
          await page.keyboard.press(side === sell ? "Tab" : "Shift+Tab");
          await expect(side).toBeFocused();
          await expect(side).toHaveAttribute("aria-pressed", "false");
          expect.soft(await side.evaluate(el => {
            const css = getComputedStyle(el);
            return [css.outlineStyle, css.outlineWidth, css.outlineColor];
          })).toEqual(["solid", "2px", theme === "dark" ? "rgb(255, 255, 255)" : "rgb(13, 13, 16)"]);
          await page.keyboard.press(side === sell ? "Enter" : "Space");
          await expect(side).toBeFocused();
          await expect(side).toHaveAttribute("aria-pressed", "true");
          const style = await side.evaluate(button => {
            const css = getComputedStyle(button);
            const box = button.getBoundingClientRect();
            const centre = box.left + box.width / 2;
            return {
              fill: css.backgroundColor, label: css.color, outline: css.outlineWidth,
              visible: [box.top + 1, box.bottom - 1].every(y => button.contains(document.elementFromPoint(centre, y))),
              transition: css.transitionDuration === "0s" ? "none" : css.transitionProperty,
            };
          });
          expect.soft(style).toMatchObject({
            fill: (side === buy) === (direction === "greenup") ? green : red, label, outline: "2px", visible: true,
          });
          expect.soft(style.transition).not.toMatch(/(^|, )(all|color|background-color)(,|$)/);
        }
      }
    });
  }
}

test("Advanced shows independent side-by-side drafts from 1280px and one form below it", async ({ page }) => {
  await page.setViewportSize({width:1280,height:900});
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", {name:"Advanced", exact:true}).click();
  const buy = page.getByRole("group", {name:"Buy order",exact:true});
  const sell = page.getByRole("group", {name:"Sell order",exact:true});
  await expect(buy).toBeVisible(); await expect(sell).toBeVisible();
  await expect(buy.getByText("Keys act on this side.")).toBeVisible();
  await page.locator("body").click({position:{x:1,y:1}});
  await page.keyboard.press("s");
  await expect(sell.getByText("Keys act on this side.")).toBeVisible();
  await expect(buy.getByText("Keys act on this side.")).toHaveCount(0);
  // Both at once: the connection warning can appear between two reads and move the page.
  const [left, right] = await page.getByRole("group", {name:/^(Buy|Sell) order$/}).evaluateAll(els => els.map(el => {
    const { x, y, width } = el.getBoundingClientRect(); return { x, y, width };
  }));
  expect(right.x).toBeGreaterThanOrEqual(left.x + left.width - 1);
  expect(Math.abs(right.y-left.y)).toBeLessThan(2);
  await buy.getByRole("textbox",{name:/Amount/}).focus();
  await expect(buy.getByText("Keys act on this side.")).toBeVisible();
  await buy.getByRole("textbox",{name:/Amount/}).fill("2");
  await sell.getByRole("textbox",{name:/Amount/}).fill("8");
  await expect(buy.getByRole("textbox",{name:/Amount/})).toHaveValue("2");
  await page.setViewportSize({width:1279,height:900});
  await expect(page.getByRole("textbox",{name:/Amount/})).toHaveCount(1);
  await expect(page.getByRole("textbox",{name:/Amount/})).toHaveValue("8");
  await page.setViewportSize({width:1440,height:900});
  await expect(buy.getByRole("textbox",{name:/Amount/})).toHaveValue("2");
  await expect(sell.getByRole("textbox",{name:/Amount/})).toHaveValue("8");
});

test("the draft handoff warns for the side it replaces and preserves the other side", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/trading/UnitVQ?view=simple");
  const view = (name: string) => page.getByRole("button", { name, exact: true });
  await view(TERMS.advanced).click();
  const buy = page.getByRole("group", { name: "Buy order", exact: true });
  const sell = page.getByRole("group", { name: "Sell order", exact: true });
  await sell.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly }).check();
  await view(TERMS.simple).click();
  await view(PRICE_DRAFT.title).click();
  const dialog = page.getByRole("dialog", { name: PRICE_DRAFT.title });
  await expect(dialog.getByText(PRICED_ORDER.advanced)).toBeVisible();
  await expect(dialog.getByText(PRICED_ORDER.replace)).toHaveCount(0);
  await dialog.getByRole("button", { name: PRICE_DRAFT.back }).click();
  await page.getByRole("tab", { name: SIMPLE_TRADE.sell, exact: true }).click();
  await view(PRICE_DRAFT.title).click();
  await expect(dialog.getByText(PRICED_ORDER.replace)).toBeVisible();
  await dialog.getByLabel(PRICE_DRAFT.sellAmount("Unit")).fill("7");
  await dialog.getByLabel(PRICE_DRAFT.price("Unit", "VQ")).fill("2");
  await dialog.getByRole("button", { name: PRICE_DRAFT.apply }).click();
  await expect(sell.getByRole("textbox", { name: /Amount/ })).toHaveValue("7");
  await expect(sell.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly })).not.toBeChecked();
  await expect(buy.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
});

test.describe("Simple trade reflow on a phone", () => {
  test.use({ viewport: { width: 320, height: 844 }, hasTouch: true, isMobile: true });

  for (const scale of [2, 4]) {
    test(`keeps Simple controls inside 320 CSS px at ${scale * 100}% text`, async ({ page }) => {
      await page.goto("/trading/UnitVQ?view=simple");
      const main = page.getByRole("main");
      const amount = main.getByRole("textbox").first();
      await amount.fill("12.3");
      const actions = [
        main.getByRole("button", { name: "Find a market" }),
        main.getByRole("button", { name: TERMS.advanced, exact: true }),
        main.getByRole("button", { name: "Check prices", exact: true }),
        main.getByRole("tab", { name: SIMPLE_TRADE.buy, exact: true }),
        main.getByRole("tab", { name: SIMPLE_TRADE.sell, exact: true }),
        amount,
        main.getByRole("button", { name: "Check again", exact: true }),
        main.getByRole("button", { name: TERMS.advancedView, exact: true }),
        main.getByRole("button", { name: "Show waiting trades", exact: true }),
      ];
      const normal = await Promise.all(actions.map(action => action.evaluate(el => parseFloat(getComputedStyle(el).fontSize))));
      await page.evaluate(async factor => {
        document.documentElement.style.fontSize = factor * 100 + "%";
        await document.fonts.ready;
      }, scale);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
      const connect = page.getByRole("banner").getByRole("button", { name: "Connect wallet" });
      await expect(connect).toBeVisible();
      expect.soft(await connect.evaluate(el => el.getBoundingClientRect().right), "Header wallet").toBeLessThanOrEqual(321);
      for (const [i, action] of actions.entries()) {
        const measured = await action.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return {
            label: el.getAttribute("aria-label") || el.textContent || el.tagName,
            fits: rect.left >= -1 && rect.right <= 321 && rect.width > 0 && el.scrollWidth <= el.clientWidth + 1,
            font: parseFloat(getComputedStyle(el).fontSize),
          };
        });
        expect.soft(measured.fits, measured.label).toBe(true);
        if (i > 0) expect.soft(measured.font, measured.label).toBeGreaterThanOrEqual(normal[i] * scale - 0.1);
      }
      await expect(amount).toHaveValue("12.3");
      await main.getByText("Move a draft to your wallet browser").press("Enter");
      const picker = main.getByLabel("Open draft file");
      await expect(picker).toBeVisible();
      expect.soft(await picker.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(321);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
    });
  }
});

test("Simple tab accessibility follows the selected side in the browser", async ({ page }) => {
  await page.goto("/trading/UnitVQ?view=simple");
  const main = page.getByRole("main");
  const list = main.getByRole("tablist", { name: /buy or sell/i });
  await expect(list).toBeVisible();
  const sell = list.getByRole("tab", { name: SIMPLE_TRADE.sell, exact: true });
  await sell.click();
  const panel = main.getByRole("tabpanel", { name: SIMPLE_TRADE.sell, exact: true });
  await expect(panel).toBeVisible();
  await expect(sell).toHaveAttribute("aria-controls", await panel.getAttribute("id") ?? "");
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("textbox", { name: /you sell/i })).toBeFocused();
});

for (const theme of ["dark", "light"]) {
  for (const width of [320, 1280]) {
    test(`Simple side labels keep contrast and keyboard focus in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const green = theme === "dark" ? "rgb(12, 165, 100)" : "rgb(8, 127, 76)";
      const red = theme === "dark" ? "rgb(255, 77, 77)" : "rgb(164, 19, 19)";
      const label = theme === "dark" ? "rgb(6, 7, 10)" : "rgb(255, 255, 255)";
      for (const direction of ["greenup", "redup"]) {
        await page.goto("/trading/UnitVQ?view=simple");
        await page.evaluate(({ theme, direction }) => {
          localStorage.setItem("nova-theme", theme);
          localStorage.setItem("nova-updown", direction);
        }, { theme, direction });
        await page.reload();
        const list = page.getByRole("tablist", { name: SIMPLE_TRADE.chooseSide });
        const buy = list.getByRole("tab", { name: SIMPLE_TRADE.buy, exact: true });
        const sell = list.getByRole("tab", { name: SIMPLE_TRADE.sell, exact: true });
        await buy.focus();
        for (const side of [sell, buy]) {
          await page.keyboard.press(side === sell ? "ArrowRight" : "ArrowLeft");
          await expect(side).toBeFocused();
          await expect(side).toHaveAttribute("aria-selected", "true");
          await expect(side).toHaveCSS("background-color", (side === buy) === (direction === "greenup") ? green : red);
          await expect(side).toHaveCSS("color", label);
          await expect(side).toHaveCSS("outline-style", "solid");
          await expect(side).toHaveCSS("outline-width", "2px");
          await expect(side).toBeInViewport({ ratio: 0.99 });
          // A sticky navigation bar can obscure a focused tab that is inside the viewport.
          expect.soft(await side.evaluate(tab => {
            const { left, width, top, bottom } = tab.getBoundingClientRect();
            return [top + 1, bottom - 1].every(y => tab.contains(document.elementFromPoint(left + width / 2, y)));
          })).toBe(true);
          for (const tab of [buy, sell]) {
            const style = await tab.evaluate(el => {
              const css = getComputedStyle(el);
              return css.transitionDuration === "0s" ? "none" : css.transitionProperty;
            });
            expect.soft(style).not.toMatch(/(^|, )(all|color|background-color)(,|$)/);
          }
        }
      }
    });
  }
}

test("Simple keyboard users can change side and reach the amount directly", async ({ page }) => {
  await page.goto("/trading/UnitVQ?view=simple");
  const main = page.getByRole("main");
  const buy = main.getByRole("tab", { name: SIMPLE_TRADE.buy, exact: true });
  const sell = main.getByRole("tab", { name: SIMPLE_TRADE.sell, exact: true });
  const amount = main.getByRole("textbox").first();
  await buy.focus();
  await page.keyboard.press("ArrowRight");
  await expect(sell).toBeFocused();
  await expect(sell).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(buy).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(amount).toBeFocused();
  await expect(amount).toHaveCSS("outline-style", "solid");
  await expect(amount).toHaveCSS("outline-width", "2px");
  await expect(amount).not.toHaveCSS("outline-color", "rgba(0, 0, 0, 0)");
  await page.keyboard.press("Shift+Tab");
  await expect(buy).toBeFocused();
});

test.describe("Simple trade touch targets", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const [width, scale] of [[320, 100], [390, 200], [768, 100]]) {
    test(`trade actions at ${width}px with ${scale}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/trading/UnitVQ?view=simple");
      const main = page.getByRole("main");
      const buy = main.getByRole("tab", { name: SIMPLE_TRADE.buy, exact: true });
      const sell = main.getByRole("tab", { name: SIMPLE_TRADE.sell, exact: true });
      await expect(buy).toBeVisible();
      await page.evaluate(async size => {
        document.documentElement.style.fontSize = size + "%";
        await document.fonts.ready;
      }, scale);
      const draft = main.getByText("Move a draft to your wallet browser");
      await draft.tap();
      const actions = [
        main.getByRole("combobox"), main.locator("summary").filter({ hasText: /we stop if the price moves/ }),
        draft, main.getByRole("link", { name: /market link/i }),
        main.getByRole("button", { name: "Save draft file" }), main.getByLabel("Open draft file"),
        buy, sell, main.getByRole("textbox").first(),
        ...["Find a market", TERMS.simple, TERMS.advanced, "Check prices", "Check again",
          "25%", "50%", "75%", SIMPLE_TRADE.max, PRICE_DRAFT.title, TERMS.advancedView,
          "Show waiting trades"].map(name => main.getByRole("button", { name, exact: true })),
      ];
      for (const action of actions) {
        await expect(action).toBeVisible();
        const size = await action.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return { name: el.getAttribute("aria-label") || el.textContent || el.tagName,
            width: rect.width, height: rect.height, left: rect.left, right: rect.right };
        });
        expect.soft(size.width, size.name + " width").toBeGreaterThanOrEqual(44);
        expect.soft(size.height, size.name + " height").toBeGreaterThanOrEqual(44);
        expect.soft(size.left, size.name).toBeGreaterThanOrEqual(-1);
        expect.soft(size.right, size.name).toBeLessThanOrEqual(width + 1);
      }
      await draft.tap();
      await sell.tap();
      await expect(sell).toHaveAttribute("aria-selected", "true");
      await buy.tap();
      await expect(buy).toHaveAttribute("aria-selected", "true");
    });
  }
});

test.describe("Market finder touch and reflow", () => {
  test.use({ viewport: { width: 320, height: 844 }, hasTouch: true, isMobile: true });

  for (const scale of [100, 200, 400]) {
    test(`search and filter at 320px with ${scale}% text`, async ({ page }) => {
      await page.goto("/trading/UnitVQ?view=simple");
      const opener = page.getByRole("button", { name: "Find a market" });
      await expect(opener).toBeVisible();
      await page.evaluate(async size => {
        document.documentElement.style.fontSize = size + "%";
        await document.fonts.ready;
      }, scale);
      const nav = page.getByRole("navigation", { name: "Main pages" });
      const links = nav.getByRole("link");
      await expect(links).toHaveCount(4);
      // Even with all four labels stacked, the market controls need room above them.
      expect.soft(await nav.evaluate(el => el.getBoundingClientRect().height / innerHeight),
        "Bottom tabs leave most of the screen free").toBeLessThan(0.5);
      for (const link of await links.all()) {
        await link.focus();
        await expect(link).toBeInViewport();
      }
      await opener.tap();
      const finder = page.getByRole("group", { name: "Find a market" });
      const search = finder.getByRole("searchbox");
      const filter = finder.getByRole("checkbox", { name: "Favourites only" });
      await expect(search).toBeFocused();
      await expect(finder.getByRole("button").first()).toBeVisible();
      for (const control of [search, finder.locator("label"), ...await finder.getByRole("button").all()]) {
        const box = await control.evaluate(el => {
          const r = el.getBoundingClientRect();
          return { name: el.getAttribute("aria-label") || el.textContent, left: r.left, right: r.right,
            width: r.width, height: r.height };
        });
        expect.soft(box.left, box.name).toBeGreaterThanOrEqual(-1);
        expect.soft(box.right, box.name).toBeLessThanOrEqual(321);
        expect.soft(box.width, box.name).toBeGreaterThanOrEqual(44);
        expect.soft(box.height, box.name).toBeGreaterThanOrEqual(44);
      }
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
      await search.fill("absent");
      await expect(finder.getByRole("button")).toHaveCount(0);
      await search.clear();
      await finder.locator("label").tap({ timeout: 5000 });
      await expect(filter).toBeChecked();
      await filter.press("Escape");
      await expect(finder).toBeHidden();
      await expect(opener).toBeFocused();
    });
  }
});

test("Advanced corrections stay with the right side and field across the 1280px breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const buy = page.getByRole("group", { name: "Buy order", exact: true });
  const sell = page.getByRole("group", { name: "Sell order", exact: true });
  const price = buy.getByRole("textbox", { name: /Price/ });
  const amount = sell.getByRole("textbox", { name: /Amount/ });
  await buy.getByText("Price (VQ)", { exact: true }).click();
  await expect.soft(price).toBeFocused({ timeout: 600 });
  await price.fill("1..2");
  await sell.getByText("Amount (Unit)", { exact: true }).click();
  await expect.soft(amount).toBeFocused({ timeout: 600 });
  await amount.fill("0");
  await expect.soft(price).toHaveAccessibleDescription(/price.*digits/i, { timeout: 600 });
  await expect.soft(amount).toHaveAccessibleDescription(/amount.*greater than zero/i, { timeout: 600 });
  await expect(sell.getByRole("textbox", { name: /Price/ })).not.toHaveAttribute("aria-invalid", "true");
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(buy).toHaveCount(0);
  await page.addStyleTag({ content: "html { font-size: 200% !important }" });
  await expect.soft(amount).toHaveAttribute("aria-invalid", "true", { timeout: 600 });
  const warning = sell.getByText(/amount.*greater than zero/i);
  for (const control of [amount, warning]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await amount.fill(".12");
  await expect(amount).toBeFocused();
  await expect(warning).toHaveCount(0);
  await expect(amount).not.toHaveAttribute("aria-describedby");
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.soft(price).toHaveAccessibleDescription(/price.*digits/i, { timeout: 600 });
  await expect(amount).toHaveValue(".12");
});

for (const theme of ["light", "dark"]) {
  test(`Advanced grouping stays tappable during a market notice after Tab in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
    await expect(page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable })).toBeVisible();
    await expect(notice).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
    await grouping.selectOption("100");
    await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
    await grouping.focus();
    await page.keyboard.press("Tab");
    const retry = main.locator(":focus");
    await expect(retry).toHaveRole("button");
    await expect(retry).toHaveAccessibleName(SHELL.tryAgain);
    await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
    await expect(grouping).toHaveValue("100");

    // A locator click can scroll the target clear or wait out the notice.
    // Check where an immediate tap would actually land while retry has focus.
    const target = await grouping.evaluate(async select => {
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const box = select.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return select.contains(hit) ? "selector" : hit?.closest("[data-sonner-toast]") ? "notice" : hit?.tagName;
    });
    await expect(notice).toBeVisible();
    await expect(notice).not.toHaveAttribute("data-removed", "true");
    expect(target, "a tap to restore 1x reaches the selector during the notice").toBe("selector");
    await grouping.selectOption("1");
    await expect(grouping).toHaveValue("1");
    await expect(main.getByText(TERMINAL.deepError)).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, size] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
    test(`Advanced grouping recovery during notices in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
      const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
      const close = notice.locator("[data-close-button]");
      await expect(warning).toBeVisible();
      await expect(close).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const sell = main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true });
      if (width === 320) await sell.press("Enter");
      const form = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await price.fill("3");
      await amount.fill("8");
      const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
      const error = main.getByText(TERMINAL.deepError);
      const hint = main.getByText(TERMINAL.deepHint);
      await grouping.selectOption("100");
      await expect(error).toBeVisible();
      await grouping.press("Tab");
      const retry = main.getByRole("button", { name: SHELL.tryAgain, exact: true });
      await expect(retry).toBeFocused();
      await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);

      const checkTargets = async () => {
        await page.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        const selector = (await grouping.boundingBox())!;
        const header = await page.locator("header").first().boundingBox();
        const visibleTop = Math.max(0, header ? header.y + header.height : 0);
        expect.soft(selector.y, "the grouping selector stays below the visible header after Tab").toBeGreaterThanOrEqual(visibleTop);
        const captions = main.locator("[data-book-heading] + div");
        await expect.soft(captions).toBeInViewport({ ratio: 1, timeout: 350 });
        for (const control of [grouping, retry, close, error, hint]) {
          const covered = await control.evaluate(el => {
            const box = el.getBoundingClientRect();
            const x = box.left + box.width / 2;
            return [box.top + 1, box.bottom - 1, box.top + box.height / 2].some(y =>
              !el.contains(document.elementFromPoint(x, y)));
          });
          expect.soft(covered, control.toString() + " stays reachable").toBe(false);
        }
        const box = (await notice.boundingBox())!;
        const nav = await page.locator("nav.sticky").boundingBox();
        expect.soft(box.y + box.height).toBeLessThanOrEqual(nav?.y ?? 720);
        await expect(notice).not.toHaveAttribute("data-removed", "true");
        await expect(retry).toBeFocused();
        await expect(retry).toHaveCSS("outline-width", "2px");
        await expect(grouping).toHaveValue("100");
      };
      await checkTargets();

      // After Tab the notice can miss Retry but hide the next heading and
      // its loading line. Visibility alone does not detect a fixed overlay.
      const trades = main.getByRole("region", { name: TERMINAL.recentTrades });
      const reading = trades.getByRole("status");
      await expect(reading).toHaveText(TERMINAL.tradesLoading);
      const message = (await notice.boundingBox())!;
      for (const item of [trades.getByRole("heading", { name: TERMINAL.recentTrades }), reading]) {
        if (width === 320 && size === 100) await expect(item).toBeInViewport({ ratio: 1 });
        const overlap = await item.evaluate((el, toast) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Array.from(range.getClientRects()).some(line =>
            line.left < toast.x + toast.width && line.right > toast.x &&
            line.top < toast.y + toast.height && line.bottom > toast.y);
        }, message);
        expect.soft(overlap, (await item.innerText()) + " is clear of the market notice").toBe(false);
      }
      if (width === 320) {
        const previous = await page.evaluate(() => scrollY);
        const title = trades.getByRole("heading");
        await title.evaluate(el => el.scrollIntoView({ block: "start" }));
        await page.evaluate(() => new Promise(requestAnimationFrame));
        for (const line of [title, reading]) {
          const unobscured = await line.evaluate(el => {
            const r = el.getBoundingClientRect();
            return [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.x + r.width / 2, y)));
          });
          expect.soft(unobscured, (await line.innerText()) + " is readable on scroll").toBe(true);
        }
        await page.evaluate(y => window.scrollTo(0, y), previous);
        await page.evaluate(() => new Promise(requestAnimationFrame));
        await expect(retry).toBeFocused();
      }
      await expect(notice).not.toHaveAttribute("data-removed", "true");
      await page.keyboard.press("Enter");
      await expect(error).toBeVisible();
      await expect(retry).toHaveAttribute("aria-disabled", "false");
      await checkTargets();
      // A notice's invisible hover area must not take the last few pixels
      // of the button. Use screen coordinates so Playwright cannot scroll it.
      const edge = (await retry.boundingBox())!;
      await retry.evaluate(button => button.addEventListener("click", () => {
        button.dataset.receivedClick = "true";
      }, { once: true }));
      await page.mouse.click(edge.x + edge.width / 2, edge.y + edge.height - 2);
      await expect(retry).toHaveAttribute("data-received-click", "true", { timeout: 400 });
      await expect(error).toBeVisible();
      await expect(retry).toHaveAttribute("aria-disabled", "false");
      await expect(notice).toBeVisible();
      await page.keyboard.press("Shift+Tab");
      await expect(grouping).toBeFocused();
      await expect(grouping).toHaveCSS("outline-width", "2px");
      for (const item of [grouping, main.getByText(ADVANCED_TERMS.book, { exact: true })]) {
        expect.soft(await item.evaluate(el => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        }), "Shift+Tab leaves the book title and selector clear").toBe(true);
      }
      await page.keyboard.press("Tab");
      await expect(retry).toBeFocused();

      // Reproduce the banner leaving on reconnection with the same notice
      // still mounted. No external node, order or wallet is involved.
      await warning.evaluate(node => node.setAttribute("hidden", ""));
      await expect(warning).toBeHidden();
      await checkTargets();
      const rect = (await close.boundingBox())!;
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
      await page.mouse.down();
      expect(await close.boundingBox()).toEqual(rect);
      await page.mouse.up();
      await expect(notice).toHaveCount(0, { timeout: 900 });
      await grouping.selectOption("1");
      await expect(grouping).toHaveValue("1");
      await expect(error).toHaveCount(0);
      await expect(price).toHaveValue("3");
      await expect(amount).toHaveValue("8");
      if (width === 320) await expect(sell).toHaveAttribute("aria-pressed", "true");
      else await expect(form.getByText(TERMINAL.active)).toBeVisible();
      await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
}

test("Advanced grouping keeps both actions reachable when a second notice expands", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
  await expect(warning).toBeVisible();
  const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
  await grouping.selectOption("100");
  await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
  await grouping.press("Tab");
  const retry = main.getByRole("button", { name: SHELL.tryAgain, exact: true });
  await expect(retry).toBeFocused();

  // Keep the fixture chart notice open while the catalogue finishes its automatic retries.
  const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
  const front = stack.first().locator("[data-close-button]");
  await front.hover();
  await expect(stack.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible({ timeout: 15000 });
  await expect(stack).toHaveCount(2);
  await page.mouse.move(1, 1);
  await expect(stack.first()).toHaveAttribute("data-expanded", "false");
  const readableGuidance = async (state: string) => {
    await expect(retry).toBeFocused();
    await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
    await expect(stack).toHaveCount(2);
    // A visible paragraph can have entire lines under a floating message.
    // Check each rendered line of both the error and the 1x instruction.
    for (const text of [TERMINAL.deepError, TERMINAL.deepHint]) {
      const covered = await main.getByText(text, { exact: true }).evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects()).flatMap((r, i) =>
          [0.1, 0.5, 0.9].every(x => el.contains(document.elementFromPoint(
            r.left + r.width * x, r.top + r.height / 2))) ? [] : [i + 1]);
      });
      expect.soft(covered, state + " notices obscure lines of " + text).toEqual([]);
    }
  };
  await readableGuidance("Collapsed");
  const before = (await front.boundingBox())!;
  await front.hover();
  await expect(stack.last()).toHaveAttribute("data-expanded", "true");
  await expect(page.getByText(MARKET_SWITCH.retryHint)).toBeVisible();
  expect(await front.boundingBox()).toEqual(before);
  await readableGuidance("Expanded");
  const bar = (await page.locator("nav.sticky").boundingBox())!;
  for (const control of [retry, grouping, ...await stack.locator("[data-close-button]").all()]) {
    const clear = await control.evaluate(el => {
      const r = el.getBoundingClientRect();
      return [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    });
    expect.soft(clear, control.toString() + " is clear of the full stack").toBe(true);
    const box = (await control.boundingBox())!;
    expect.soft(box.y + box.height).toBeLessThanOrEqual(bar.y);
  }
  await expect(retry).toBeFocused();
  // The enlarged phone cannot fit both panels at once. Scroll the read
  // into view without dismissing a notice or changing the active control.
  const trades = main.getByRole("region", { name: TERMINAL.recentTrades });
  const title = trades.getByRole("heading");
  const failed = trades.getByRole("alert");
  await expect(failed).toHaveText(TERMINAL.tradesFailed, { timeout: 5000 });
  await expect(trades.getByText(TERMINAL.tradesEmpty)).toHaveCount(0);
  const check = trades.getByRole("button", { name: TERMINAL.checkTrades });
  const previous = await page.evaluate(() => scrollY);
  await title.evaluate(el => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await front.hover();
  await expect(stack.last()).toHaveAttribute("data-expanded", "true");
  const side = main.locator(".advanced-side");
  for (const item of [title, failed, check, side]) {
    // Reach the order panel by scrolling further on enlarged phones.
    // The read, both notices and the full form do not fit in one viewport.
    if (item === side) {
      await side.evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await front.hover();
      await expect(stack.last()).toHaveAttribute("data-expanded", "true");
    }
    const clear = await item.evaluate(el => {
      const r = el.getBoundingClientRect();
      return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
        el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    });
    expect.soft(clear, (await item.innerText()) + " stays readable with both notices").toBe(true);
  }
  await expect(retry).toBeFocused();
  await page.evaluate(y => window.scrollTo(0, y), previous);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await front.click();
  await expect(stack).toHaveCount(1);
  await front.click();
  await expect(stack).toHaveCount(0);
  await expect(grouping).toHaveValue("100");
  await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
  await expect(main.getByText(TERMINAL.deepHint)).toBeInViewport({ ratio: 1 });
});

test("Advanced book grouping stays reachable at 320px and large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const grouping = page.getByRole("combobox", { name: "Group prices by tick" });
  await expect(grouping).toBeVisible();
  for (const size of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, size);
    const box = (await grouping.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await grouping.selectOption("100");
  await expect(grouping).toHaveValue("100");
});

test("signed-out shortcut help describes price selection without offering review", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const help = page.getByText(/B selects Buy/);
  await expect(help).toBeVisible();
  await expect(help).toContainText(/on a book price/i);
  await expect(help).not.toContainText(/Enter (sends|opens)/i, { timeout: 600 });
  expect(await help.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= 320)).toBe(true);
});

for (const theme of ["light", "dark"]) {
  test(`Advanced duration and Price label stay usable during a market notice in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
    await expect(warning).toBeVisible();
    const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
    const close = notice.locator("[data-close-button]");
    await expect(close).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
    const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
    const price = form.getByRole("textbox", { name: label });
    const caption = form.getByText(label, { exact: true });
    const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
    const post = form.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly });
    const expires = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
    const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    await price.evaluate(el => el.scrollIntoView({ block: "center" }));
    await price.fill("0.80");
    for (const [key, controls] of [
      ["Tab", [duration, post, expires, amount]],
      ["Shift+Tab", [expires, post, duration, price]],
    ] as const) {
      for (const control of controls) {
        await page.keyboard.press(key);
        await expect(control).toBeFocused();
        if (control !== expires && control !== price) continue;
        const adjacent = control === price ? duration : caption;
        const result = await adjacent.evaluate(async el => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          const box = el.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return el.contains(hit) ? "clear" : hit?.closest("[data-sonner-toast]") ? "notice" : "other";
        });
        expect.soft(result, key + " keeps " + (control === price ? ORDER_OPTIONS.tif : label) + " reachable").toBe("clear");
        await expect(close).toBeVisible();
      }
    }
    await expect(notice).not.toHaveAttribute("data-removed", "true");
    await expect(price).toHaveValue("0.80");
    await expect(amount).toHaveValue("");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test("Advanced duration and Price label remain clear while two notices expand", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
  const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
  const caption = form.getByText(label, { exact: true });
  const price = form.getByRole("textbox", { name: label });
  const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
  await price.fill("0.80");
  await price.press("Tab");
  await expect(duration).toBeFocused();
  await caption.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 40));
  const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
  const front = stack.first().locator("[data-close-button]");
  await front.hover();
  await expect(stack.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible({ timeout: 15000 });
  await expect(stack).toHaveCount(2);
  await page.mouse.move(1, 1);
  await expect(stack.first()).toHaveAttribute("data-expanded", "false");
  const before = (await front.boundingBox())!;
  await front.hover();
  await expect(stack.last()).toHaveAttribute("data-expanded", "true");
  expect(await front.boundingBox()).toEqual(before);
  const bar = (await page.locator("nav.sticky").boundingBox())!;
  for (const control of [caption, price, duration, ...await stack.locator("[data-close-button]").all()]) {
    expect.soft(await control.evaluate(el => {
      const r = el.getBoundingClientRect();
      return [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    }), control.toString() + " is clear of both notices").toBe(true);
    const box = (await control.boundingBox())!;
    expect.soft(box.y + box.height).toBeLessThanOrEqual(bar.y);
  }
  await expect(duration).toBeFocused();
  await front.click();
  await expect(stack).toHaveCount(1);
  await front.click();
  await expect(stack).toHaveCount(0);
  await expect(price).toHaveValue("0.80");
  await expect(duration).toHaveValue("gtc");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

for (const theme of ["light", "dark"]) {
  for (const [width, size] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
    for (const side of ["buy", "sell"]) {
      test(`Advanced duration and Price label during reconnect on ${side} in ${theme} at ${width}px with ${size}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
        await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
        const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
        const close = notice.locator("[data-close-button]");
        await expect(warning).toBeVisible();
        await expect(close).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const choice = main.getByRole("button", { name: side === "sell" ? SIMPLE_TRADE.sell : SIMPLE_TRADE.buy, exact: true });
        if (width === 320 && side === "sell") await choice.press("Enter");
        const form = main.getByRole("group", { name: side === "sell" ? TERMINAL.sellForm : TERMINAL.buyForm, exact: true });
        const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
        const caption = form.getByText(label, { exact: true });
        const price = form.getByRole("textbox", { name: label });
        const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
        const expires = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
        const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        await amount.fill("8");
        await price.fill("0.80");
        await expires.selectOption("1h");
        await price.focus();
        // Read the price and duration together between the sticky edges.
        await duration.evaluate((el, label) => {
          const top = Math.max(0, document.querySelector("header")!.getBoundingClientRect().bottom);
          const bottom = innerHeight - document.querySelector("nav.sticky")!.getBoundingClientRect().height;
          const middle = (el.getBoundingClientRect().bottom + label.getBoundingClientRect().top) / 2;
          window.scrollBy(0, middle - (top + bottom) / 2);
        }, await caption.elementHandle());
        const clear = async () => {
          await page.evaluate(async () => {
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
          });
          for (const target of [caption, price, duration]) {
            const hit = await target.evaluate(el => {
              const r = el.getBoundingClientRect();
              return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
                el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
            });
            expect.soft(hit, target.toString() + " stays reachable").toBe(true);
          }
        };
        await clear();
        await page.keyboard.press("Tab");
        await expect(duration).toBeFocused();
        await clear();
        await page.keyboard.press("Shift+Tab");
        await expect(price).toBeFocused();
        // Hit the native control without scrolling it or waiting out the notice.
        const menu = (await duration.boundingBox())!;
        await page.mouse.click(menu.x + menu.width / 2, menu.y + menu.height / 2);
        await page.keyboard.press("Escape");
        await expect(duration).toBeFocused({ timeout: 500 });
        await expect(close).toBeVisible();

        // Scroll back while the duration has focus. At phone width the
        // default notice position would cover the Price label on reconnect.
        if (width === 320) {
          await caption.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 72));
          await clear();
        }
        // The connection warning leaves the layout before the notice expires.
        await warning.evaluate(node => node.setAttribute("hidden", ""));
        await expect(warning).toBeHidden();
        await clear();
        const target = (await close.boundingBox())!;
        expect(target.width).toBeGreaterThanOrEqual(44);
        expect(target.height).toBeGreaterThanOrEqual(44);
        const bar = await page.locator("nav.sticky").boundingBox();
        expect(target.y + target.height).toBeLessThanOrEqual(bar?.y ?? 720);
        await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
        await page.mouse.down();
        expect(await close.boundingBox()).toEqual(target);
        await page.mouse.up();
        await expect(notice).toHaveCount(0, { timeout: 900 });
        await caption.click();
        await expect(price).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(duration).toBeFocused();
        await clear();
        await expect(price).toHaveValue("0.80");
        await expect(amount).toHaveValue("8");
        await expect(duration).toHaveValue("gtc");
        await expect(expires).toHaveValue("1h");
        if (width === 320) await expect(choice).toHaveAttribute("aria-pressed", "true");
        else await expect(form.getByText(TERMINAL.active)).toBeVisible();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      });
    }
  }
}

for (const theme of ["light", "dark"]) {
  for (const size of [100, 200]) {
    test(`Advanced keyboard return shows the Price label in ${theme} at 320px with ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/trading/UnitVQ?view=simple");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await expect(page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
      const caption = form.getByText(label, { exact: true });
      const price = form.getByRole("textbox", { name: label });
      const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
      await price.fill("0.80");
      await price.press("Tab");
      await expect(duration).toBeFocused();
      // A manual scroll leaves the field in view but its unit above the screen.
      await price.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 2));
      await expect(caption).not.toBeInViewport();
      await page.keyboard.press("Shift+Tab");
      await expect(price).toBeFocused();
      await expect(price).toBeInViewport({ ratio: 1 });
      await expect.soft(caption).toBeInViewport({ ratio: 1, timeout: 900 });
      await expect(price).toHaveAccessibleName(label);
      await expect(price).toHaveValue("0.80");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
}

for (const [width, size] of [[320, 100], [320, 200], [1280, 100], [1280, 200]] as const) {
  test(`Advanced keyboard focus clears navigation at ${width}px and ${size}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("/trading/UnitVQ?view=simple");
    await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "No connection" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
    const price = form.getByRole("textbox", { name: /Price/ });
    const amount = form.getByRole("textbox", { name: /Amount/ });
    const expires = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
    const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
    const post = form.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly });
    await price.evaluate(el => el.scrollIntoView({ block: "center" }));
    await price.fill("0.80");
    for (const [key, controls] of [
      ["Tab", [duration, post, expires, amount]],
      ["Shift+Tab", [expires, post, duration, price]],
    ] as const) {
      for (const control of controls) {
        await page.keyboard.press(key);
        await expect(control).toBeFocused();
        if (control === post || control === duration) continue;
        const field = control === price ? "Price" : control === amount ? "Amount" : ORDER_OPTIONS.expires;
        const clear = await control.evaluate(async el => {
          // Let the sticky header and the notice respond to keyboard scrolling.
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          const box = el.getBoundingClientRect();
          return box.top >= 4 && box.bottom <= innerHeight - 4 && [box.top + 1, box.bottom - 1].every(y =>
            document.elementFromPoint(box.left + box.width / 2, y) === el);
        });
        expect.soft(clear, key + " reaches the whole " + field + " field").toBe(true);
      }
    }
    // A trader can scroll the price up under the sticky header while reading the duration.
    await duration.focus();
    await price.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 2));
    await page.keyboard.press("Shift+Tab");
    await expect(price).toBeFocused();
    await expect.poll(() => price.evaluate(el => {
      const box = el.getBoundingClientRect();
      const header = document.querySelector("header")!.getBoundingClientRect();
      return box.top >= Math.max(0, header.bottom) + 4 &&
        document.elementFromPoint(box.left + box.width / 2, box.top + 1) === el;
    }), { timeout: 800 }).toBe(true);
    await expect(price).toHaveValue("0.80");
    await expect(amount).toHaveValue("");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test("Advanced option targets fit at 320px and large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const tif = page.getByRole("combobox", { name: ORDER_OPTIONS.tif });
  const expiry = page.getByRole("combobox", { name: ORDER_OPTIONS.expires });
  const post = page.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly });
  const label = page.locator("label").filter({ has: post });
  await expect(tif).toBeVisible();
  for (const size of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, size);
    if (size === 200) {
      // The outage banner can reflow between Playwright calls at double text.
      // Compare each pair in one layout, both now and after the resize observer.
      const caption = page.getByText(ORDER_OPTIONS.tif, { exact: true });
      const samples = await tif.evaluate(async (control, label) => {
        const measure = () => {
          const box = label.getBoundingClientRect();
          return {
            top: control.getBoundingClientRect().top, bottom: box.bottom,
            width: box.width, height: box.height,
            visible: label.isConnected && getComputedStyle(label).visibility === "visible",
          };
        };
        const first = measure();
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        return [first, measure()];
      }, await caption.elementHandle());
      for (const sample of samples) {
        expect.soft(sample.visible).toBe(true);
        expect.soft(sample.width).toBeGreaterThan(0);
        expect.soft(sample.height).toBeGreaterThan(0);
        expect.soft(sample.top).toBeGreaterThanOrEqual(sample.bottom);
      }
    }
    for (const target of [tif, expiry, label]) {
      const box = (await target.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
    }
  }
  await label.click();
  await expect(post).toBeChecked();
  await expiry.selectOption("1h");
  await tif.selectOption("ioc");
  await expect(post).not.toBeChecked();
  await expect(expiry).toBeDisabled();
});

test("Advanced option help follows each side independently at 1280px", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const buy = page.getByRole("group", { name: "Buy order", exact: true });
  const sell = page.getByRole("group", { name: "Sell order", exact: true });
  const buyTif = buy.getByRole("combobox", { name: ORDER_OPTIONS.tif });
  const sellTif = sell.getByRole("combobox", { name: ORDER_OPTIONS.tif });
  const expiry = sell.getByRole("combobox", { name: ORDER_OPTIONS.expires });
  await buyTif.selectOption("fok");
  await expiry.selectOption("1h");
  await expect.soft(buyTif).toHaveAccessibleDescription(ORDER_OPTIONS.tifHelp.fok, { timeout: 700 });
  await expect.soft(sellTif).toHaveAccessibleDescription(ORDER_OPTIONS.tifHelp.gtc, { timeout: 700 });
  await expect.soft(expiry).toHaveAccessibleDescription(ORDER_OPTIONS.expiresHelp, { timeout: 700 });
  await expiry.selectOption("never");
  await expect(expiry).not.toHaveAttribute("aria-describedby");
});

test("Advanced sizing targets fit a narrow screen at both text sizes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const slider = page.getByRole("slider", { name: ORDER_OPTIONS.share });
  const buttons = ["25%", "50%", "75%", "100%"].map(name => page.getByRole("button", { name, exact: true }));
  await expect(slider).toBeVisible();
  for (const size of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, size);
    for (const target of [...buttons, slider]) {
      const box = (await target.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
      expect.soft(await target.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
});

test("Advanced sizing presets belong to the right side across the desktop breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  for (const name of ["Buy order", "Sell order"]) {
    const side = page.getByRole("group", { name, exact: true });
    const presets = side.getByRole("group", { name: ORDER_OPTIONS.share });
    await expect(presets.getByRole("button")).toHaveCount(4, { timeout: 1500 });
    await expect(side.getByRole("slider", { name: ORDER_OPTIONS.share })).toBeDisabled();
  }
  await page.setViewportSize({ width: 1279, height: 720 });
  await expect(page.getByRole("group", { name: ORDER_OPTIONS.share })).toHaveCount(1);
});

test("Advanced fee explanations fit without hover at 320px and large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  await expect(page.getByText(ORDER_OPTIONS.maker, { exact: true })).toBeVisible();
  for (const size of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, size);
    for (const text of [ORDER_OPTIONS.makerHelp, ORDER_OPTIONS.takerHelp]) {
      const help = page.getByText(text, { exact: true });
      await expect(help).toBeVisible({ timeout: 1500 });
      const box = (await help.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      expect(await help.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    }
  }
});

test("Advanced fee explanations belong to each Buy and Sell rate", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const ids = new Set<string>();
  for (const side of ["Buy order", "Sell order"]) {
    const form = page.getByRole("group", { name: side, exact: true });
    for (const [label, text] of [[ORDER_OPTIONS.maker, ORDER_OPTIONS.makerHelp], [ORDER_OPTIONS.taker, ORDER_OPTIONS.takerHelp]]) {
      const rate = form.getByRole("group", { name: label, exact: true });
      await expect(rate).toHaveAccessibleDescription(text, { timeout: 1500 });
      const id = await rate.getByText(text, { exact: true }).getAttribute("id");
      expect(id).toBeTruthy();
      expect(await rate.getAttribute("aria-describedby")).toBe(id);
      ids.add(id!);
    }
  }
  expect(ids.size).toBe(4);
});

test("Advanced value labels fit with a long total at 320px and large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  await page.getByRole("textbox", { name: /Price/ }).fill("2");
  await page.getByRole("textbox", { name: /Amount/ }).fill("9007199254740993");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  for (const label of [ORDER_OPTIONS.limitValue, ORDER_OPTIONS.estimatedValue]) {
    if (label === ORDER_OPTIONS.estimatedValue) {
      await page.getByRole("button", { name: ORDER_OPTIONS.market, exact: true }).click();
    }
    const caption = page.getByText(label, { exact: true });
    await expect(caption).toBeVisible({ timeout: 1500 });
    const row = caption.locator("..");
    await expect(row).toContainText(label === ORDER_OPTIONS.limitValue ? "18,014,398,509,481,986 VQ" : ORDER_OPTIONS.unknown);
    expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= 320)).toBe(true);
  }
});

for (const [width, size] of [[320, 100], [320, 200], [320, 400], [767, 400], [768, 250], [1280, 400]]) {
  test(`Markets keyboard reaches guide and Funds across the header breakpoint at ${width}px with ${size}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("/markets");
    await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    const header = page.getByRole("banner");
    const main = page.getByRole("main");
    const guide = main.getByRole("button", { name: TOUR.close, exact: true });
    const heading = main.getByRole("heading", { name: TERMS.markets, exact: true });
    const opener = header.getByRole("button", { name: TERMS.connectWallet, exact: true });
    await expect(guide).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect.soft(await heading.evaluate(el => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const clearFocus = async (target: typeof guide) => {
      await expect(target).toBeFocused();
      expect.soft(await target.evaluate(async el => {
        await new Promise(requestAnimationFrame);
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.height >= 44 && r.width >= 44 &&
          [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
      }), await target.getAttribute("aria-label") ?? await target.innerText()).toBe(true);
    };
    await opener.focus();
    await page.keyboard.press("Tab");
    const menu = header.getByRole("button", { name: SHELL.openMenu });
    if (width < 768) {
      await clearFocus(menu);
      await page.keyboard.press("Tab");
    }
    await clearFocus(guide);
    await page.keyboard.press("Tab");
    const connect = main.getByRole("button", { name: TERMS.connectWallet, exact: true });
    await clearFocus(connect);
    await page.keyboard.press("Tab");
    await clearFocus(main.getByRole("button", { name: TOUR.lookAround, exact: true }));
    await page.keyboard.press("Shift+Tab");
    await clearFocus(connect);
    await page.keyboard.press("Shift+Tab");
    await clearFocus(guide);
    await page.keyboard.press("Shift+Tab");
    if (width >= 768) {
      await clearFocus(opener);
      await expect(header.getByRole("link", { name: TERMS.funds, exact: true })).toBeVisible();
      await expect.soft(header).toHaveCSS("position", "sticky");
    } else {
      await clearFocus(menu);
      await page.keyboard.press("Enter");
      const close = page.getByRole("button", { name: SHELL.closeMenu });
      await clearFocus(close);
      await page.keyboard.press("Escape");
      await expect(close).toHaveCount(0);
      await clearFocus(menu);
      await page.keyboard.press("Enter");
      await clearFocus(close);
      for (const name of [TERMS.home, TERMS.markets, TERMS.trade, TERMS.funds]) {
        await page.keyboard.press("Tab");
        const link = page.getByRole("link", { name, exact: true }).filter({ visible: true }).last();
        await clearFocus(link);
      }
      await close.press("Enter");
      await expect(close).toHaveCount(0);
      await clearFocus(menu);
    }
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, size] of [[320, 100], [320, 200], [320, 400], [1280, 100], [1280, 200], [1280, 400]]) {
    test(`Markets scales the header action and guide step in ${theme} at ${width}px with ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/markets");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      const header = page.getByRole("banner");
      const connect = header.getByRole("button", { name: TERMS.connectWallet, exact: true });
      const progress = main.getByText(TOUR.step(1, 3), { exact: true });
      const close = main.getByRole("button", { name: TOUR.close, exact: true });
      await expect(main.getByRole("heading", { name: TOUR.connectTitle })).toBeVisible();
      await expect(progress).toBeVisible();
      await expect(connect).toBeVisible();
      await page.evaluate(() => document.fonts.ready);

      for (const [target, base] of [[connect, 13], [progress, 12]] as const) {
        const metrics = await target.evaluate(el => {
          const box = el.getBoundingClientRect();
          return {
            font: parseFloat(getComputedStyle(el).fontSize),
            fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
              el.scrollHeight <= el.clientHeight + 1,
          };
        });
        expect.soft(metrics.font).toBeGreaterThanOrEqual(base * size / 100);
        expect.soft(metrics.fits).toBe(true);
      }
      const step = (await progress.boundingBox())!;
      const dismiss = (await close.boundingBox())!;
      expect.soft(step.x + step.width <= dismiss.x || step.y + step.height <= dismiss.y).toBe(true);
      for (const target of [connect, close]) {
        const box = (await target.boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(connect).toHaveCSS("background-color", "rgb(230, 0, 122)");
      await connect.press("Enter");
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(page.getByRole("dialog", { name: CONNECT_WALLET.title })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(connect).toBeFocused();
      await expect(progress).toBeVisible();
      await page.keyboard.press("Tab");
      if (width < 768) await page.keyboard.press("Tab");
      // The last line of the step count can sit below Close, behind the phone bar.
      const checkStep = async () => {
        await expect(close).toBeFocused();
        expect.soft(await progress.evaluate(async el => {
          await new Promise(requestAnimationFrame);
          const r = el.getBoundingClientRect();
          return [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        })).toBe(true);
      };
      await checkStep();
      await page.keyboard.press("Tab");
      await expect(main.getByRole("button", { name: TERMS.connectWallet, exact: true })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await checkStep();
    });
  }
}

for (const [width, size] of [[320, 100], [320, 200], [1280, 100], [1280, 200]] as const) {
  for (const theme of ["light", "dark"]) {
    test(`Markets first visit keeps one primary wallet action at ${width}px in ${theme} at ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/markets");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      const opener = { name: TERMS.connectWallet, exact: true };
      const header = page.getByRole("banner").getByRole("button", opener);
      const body = main.getByRole("button", opener);
      const guide = main.getByRole("heading", { name: TOUR.connectTitle });
      const dismiss = main.getByRole("button", { name: TOUR.lookAround, exact: true });
      const close = main.getByRole("button", { name: TOUR.close, exact: true });
      const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
      const retry = dialog.getByRole("button", { name: CONNECT_WALLET.recheck });
      const checkFocus = async (target = body) => {
        await expect(target).toBeFocused();
        await expect.poll(() => target.evaluate(node => {
          const { left, top, width, height } = node.getBoundingClientRect();
          return [top + 1, top + height / 2, top + height - 1].every(y =>
            node.contains(document.elementFromPoint(left + width / 2, y)));
        })).toBe(true);
      };
      const inspect = async () => {
        await expect(page.locator("html")).toHaveCSS("font-size", size === 200 ? "32px" : "16px");
        await expect(header).toHaveCSS("background-color", "rgb(230, 0, 122)");
        await expect(body).toHaveCount(1);
        await expect.soft(body).not.toHaveCSS("background-color", "rgb(230, 0, 122)", { timeout: 500 });
        await expect.soft(body).toHaveCSS("color", theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)", { timeout: 500 });
        await expect.soft(body).toHaveCSS("text-decoration-line", "underline", { timeout: 500 });
        for (const target of [header, body]) {
          const box = (await target.boundingBox())!;
          expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
          expect.soft(box.x >= 0 && box.x + box.width <= width + 1).toBe(true);
        }
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      };
      await expect(guide).toBeVisible();
      await expect.soft(main).not.toContainText(TOUR.twice, { timeout: 500 });
      await expect.soft(main).not.toContainText(TOUR.once, { timeout: 500 });
      await page.evaluate(() => document.fonts.ready);
      await inspect();
      for (const target of [dismiss, close]) {
        const box = (await target.boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
      await body.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await checkFocus();
      await expect.soft(body).toHaveCSS("outline-width", "2px", { timeout: 500 });
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(dialog.getByRole("heading", { name: CONNECT_WALLET.getWallet })).toBeVisible();
      await retry.click();
      await expect(dialog.getByText(CONNECT_WALLET.notFound)).toBeVisible();
      await expect(retry).toBeEnabled();
      await retry.evaluate(button => button.addEventListener("click", () => {
        Object.assign(window, { injectedWeb3: { talisman: { enable: async () => {
          document.documentElement.dataset.unexpectedWalletRequest = "true";
          throw new Error("Discovery must not request accounts");
        } } } });
      }, { once: true, capture: true }));
      await retry.click();
      const found = dialog.locator('[data-extension="talisman"]');
      await expect(found).toBeEnabled();
      await expect(found).toBeFocused();
      await expect(page.locator("html")).not.toHaveAttribute("data-unexpected-wallet-request", "true");
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await checkFocus();
      await expect(guide).toBeVisible();
      await expect.soft(main).not.toContainText(TOUR.twice, { timeout: 500 });
      await expect.soft(main).not.toContainText(TOUR.once, { timeout: 500 });
      await page.keyboard.press("Tab");
      await checkFocus(dismiss);
      await dismiss.press("Enter");
      await expect(guide).toHaveCount(0);
      await expect.soft(body).toBeFocused({ timeout: 600 });
      await checkFocus();
      await inspect();
      await body.click();
      await expect(dialog).toHaveCount(1);
      await page.keyboard.press("Escape");
      await checkFocus();
      await header.press("Enter");
      await expect(dialog).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(header).toBeFocused();
      await expect(page).toHaveURL(/\/markets$/);
      await page.reload();
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      await page.evaluate(() => document.fonts.ready);
      await inspect();
      await expect(body).toBeVisible();
      await expect(guide).toHaveCount(0);
      const show = main.getByRole("button", { name: TOUR.show, exact: true });
      await expect(show).toBeVisible({ timeout: 800 });
      const showBox = (await show.boundingBox())!;
      expect.soft(Math.min(showBox.width, showBox.height)).toBeGreaterThanOrEqual(44);
      await body.focus();
      await page.keyboard.press("Tab");
      await checkFocus(show);
      await show.press("Enter");
      await expect(guide).toBeVisible();
      await expect.soft(main).not.toContainText(TOUR.twice, { timeout: 500 });
      await expect.soft(main).not.toContainText(TOUR.once, { timeout: 500 });
      await checkFocus();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await inspect();
      await close.click();
      await expect(show).toBeVisible();
      await checkFocus();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
}

test.describe("Markets wallet action after guide dismissal", () => {
  test.use({ reducedMotion: "reduce" });
  for (const width of [320, 375, 1280]) for (const theme of ["light", "dark"]) {
    test(`read the focused prompt and return from the chooser in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/markets");
      const main = page.getByRole("main");
      const action = { name: TERMS.connectWallet, exact: true };
      const header = page.getByRole("banner").getByRole("button", action);
      const connect = main.getByRole("button", action);
      const show = main.getByRole("button", { name: TOUR.show, exact: true });
      const guide = main.getByRole("heading", { name: TOUR.connectTitle });
      const close = main.getByRole("button", { name: TOUR.close, exact: true });
      const later = main.getByRole("button", { name: TOUR.lookAround, exact: true });
      const visibleFocus = async (target: typeof show) => {
        await expect(target).toBeFocused();
        const clear = await target.evaluate(async el => {
          await new Promise(requestAnimationFrame);
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
          const banner = document.querySelector("header")!;
          const top = getComputedStyle(banner).position === "sticky" ? banner.getBoundingClientRect().bottom : 0;
          const nav = document.querySelector("nav.sticky")!.getBoundingClientRect();
          return style.outlineStyle === "solid" && ring >= 4 && box.height >= 44 && box.width >= 44 &&
            box.left >= ring && box.right + ring <= innerWidth && box.top >= top + ring &&
            box.bottom + ring <= (nav.height ? nav.top : innerHeight);
        });
        expect.soft(clear, target.toString() + " focus outline").toBe(true);
      };
      const check = async (size: number) => {
        await visibleFocus(connect);
        await expect(connect).toHaveCSS("text-decoration-line", "underline");
        await expect(header).toHaveCSS("background-color", "rgb(230, 0, 122)");
        const words = await connect.evaluate(renderedWords);
        expect.soft(words.map(part => part.word).join(" ")).toBe(TERMS.connectWallet);
        expect.soft(words.filter(part => part.parts !== 1 || !part.clear), "wallet action at " + size + "%").toEqual([]);
        const rect = (await connect.boundingBox())!;
        expect.soft(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
        expect.soft(await connect.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14 * size / 100);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      };
      for (const size of [100, 200, 400]) {
        await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
        await expect(guide).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        for (const dismiss of [close, later]) {
          await dismiss.press("Enter");
          await expect(guide).toHaveCount(0);
          await expect(main.getByText(SHELL.connectPrompt, { exact: true })).toBeVisible();
          await check(size);
          await page.keyboard.press("Enter");
          await expect(page.getByRole("dialog")).toHaveCount(1);
          await expect(page.getByRole("dialog", { name: CONNECT_WALLET.title })).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          await check(size);
          await page.keyboard.press("Tab");
          await visibleFocus(show);
          const words = await show.evaluate(renderedWords);
          expect.soft(words.filter(part => part.parts !== 1 || !part.clear), "Show guide at " + size + "%").toEqual([]);
          await page.keyboard.press("Enter");
          await expect(guide).toBeVisible();
          await visibleFocus(connect);
        }
      }
      await close.press("Enter");
      await expect(show).toBeVisible();
      for (const size of [100, 200, 400]) {
        await page.reload();
        await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
        await expect(guide).toHaveCount(0);
        await expect(show).toBeVisible();
        await expect(main.getByText(SHELL.connectPrompt, { exact: true })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await show.focus();
        await page.keyboard.press("Shift+Tab");
        await check(size);
      }
    });
  }
});

// Exercise the real provider and persistence. The layout fixture only observes callbacks.
test.describe("grouped notices in storage", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  const key = [DEFAULTNOTIFICATIONNAME, process.env.VENUE_GENESIS_HASH?.toLowerCase(), process.env.VENUE_ID, ""].join(":");
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 1280]) {
      test(`Long notice quantities keep digit groups in ${theme} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        const description = "12345678901234567890.125 PDEX at 1.20 USDT";
        const path = historyLink(HISTORY_TAB.orders);
        await page.addInitScript(({ key, path, theme, description }) => {
          localStorage.setItem("nova-theme", theme);
          const event = {
            id: "first", message: "Order filled", description, active: true,
            date: Date.now(), type: "Success", category: "General", href: path,
          };
          localStorage.setItem(key, JSON.stringify([event, { ...event, id: "copy" }]));
        }, { key, path, theme, description });
        await page.goto("/markets");
        await page.getByRole("button", { name: SHELL.noticesUnread(1) }).press("Enter");
        const panel = page.getByRole("dialog", { name: SHELL.notices });
        const row = panel.getByRole("listitem");
        await expect(row.getByText("x2")).toBeVisible();
        await expect(row.getByRole("link", { name: SHELL.openNotice })).toHaveAttribute("href", path);
        const details = row.locator("p");
        for (const scale of [100, 200, 400]) {
          await page.evaluate(async scale => {
            document.documentElement.style.setProperty("font-size", scale + "%", "important");
            await document.fonts.ready;
          }, scale);
          await expect(details).toHaveText(description);
          const result = await details.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const selection = window.getSelection()!;
            selection.removeAllRanges();
            selection.addRange(range);
            const selected = selection.toString();
            selection.removeAllRanges();
            const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            const lines: number[] = [];
            while (text.nextNode()) {
              const node = text.currentNode;
              for (let i = 0; i < node.textContent!.length; i++) {
                range.setStart(node, i);
                range.setEnd(node, i + 1);
                lines.push(range.getBoundingClientRect().top);
              }
            }
            const breaks = lines.flatMap((top, i) => i && lines[i - 1] !== top && i < 24 ? [i] : []);
            return { selected, breaks, text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize),
              overflow: el.scrollWidth - el.clientWidth };
          });
          expect(result.selected).toBe(description);
          expect(result.text).toBe(description);
          expect(result.size).toBeGreaterThanOrEqual(12 * scale / 100);
          // Count integer triples from the decimal point. Keep the point on the integer.
          const allowed = [2, 5, 8, 11, 14, 17, 21];
          expect.soft(result.breaks.filter(i => !allowed.includes(i)), scale + "% quantity breaks").toEqual([]);
          expect(result.overflow).toBeLessThanOrEqual(1);
          expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
        expect(await details.ariaSnapshot()).toBe("- paragraph: " + description);
        for (const action of [
          row.getByRole("link", { name: SHELL.openNotice }),
          row.getByRole("button", { name: SHELL.readNotice }),
          row.getByRole("button", { name: SHELL.noticeAction(SHELL.dismissNotice, "Order filled", 1, 1), exact: true }),
          panel.getByRole("button", { name: SHELL.clearNotices }),
        ]) {
          await page.keyboard.press("Tab");
          await expect(action).toBeFocused();
          await expect.soft(action).toBeInViewport({ ratio: 0.99, timeout: 500 });
        }
        if (width === 1280) {
          // With room for the complete short price, avoid stranding USDT.
          await page.setViewportSize({ width: 768, height: 720 });
          await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
          expect.soft(await details.evaluate(el => {
            const text = el.lastChild!;
            const range = document.createRange();
            range.setStart(text, text.textContent!.indexOf("1.20"));
            range.setEnd(text, text.textContent!.length);
            return range.getClientRects().length;
          }), "short price beside its unit").toBe(1);
        }
        expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).map(
          (n: { description: string; active: boolean }) => [n.description, n.active]), key))
          .toEqual([[description, true], [description, true]]);
      });
    }

    for (const [width, size] of [[320, 200], [375, 100], [768, 200], [1280, 100]]) {
      test(`grouped notice actions persist in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        const path = historyLink(HISTORY_TAB.orders);
        await page.addInitScript(({ key, path, theme }) => {
          localStorage.setItem("nova-theme", theme);
          if (localStorage.getItem(key) !== null) return;
          const event = {
            id: "first", message: "Order filled", description: "12345678901234567890.125 PDEX at 1.20 USDT",
            active: true, date: Date.now(), type: "Success", category: "General", href: path,
          };
          localStorage.setItem(key, JSON.stringify([
            event, { ...event, id: "copy" },
            { ...event, id: "later", message: "Another trade", date: event.date + 4000 },
            { ...event, id: "another", message: "Another trade", date: event.date + 4010 },
          ]));
        }, { key, path, theme });
        const scale = () => page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
        await page.goto("/markets");
        await scale();
        const bell = (count: number) => page.getByRole("button", { name: count ? SHELL.noticesUnread(count) : SHELL.noticesRead });
        const panel = page.getByRole("dialog", { name: SHELL.notices });
        const rows = panel.getByRole("listitem");
        const first = rows.filter({ hasText: "Order filled" });
        const next = rows.filter({ hasText: "Another trade" });
        const stored = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)!).map(
          (n: { id: string; active: boolean }) => [n.id, n.active]).sort(), key);
        await bell(2).press("Enter");
        await expect(panel.getByRole("button", { name: SHELL.closeNotices })).toBeFocused();
        await expect(panel.getByText("x2")).toHaveCount(2);
        // A links or buttons list must name the event even outside the row.
        for (const [row, title] of [[first, "Order filled"], [next, "Another trade"]] as const) {
          const view = row.getByRole("link", { name: SHELL.openNotice });
          const mark = row.getByRole("button", { name: SHELL.readNotice });
          await expect.soft(view).toHaveAccessibleName(new RegExp("^" + SHELL.openNotice + "\\b.*" + title), { timeout: 500 });
          await expect.soft(mark).toHaveAccessibleName(new RegExp("^" + SHELL.readNotice + "\\b.*" + title), { timeout: 500 });
          await expect(view).toHaveText(SHELL.openNotice);
          await expect(mark).toHaveText(SHELL.readNotice);
        }
        const before = await stored();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Escape");
        await expect(bell(2)).toBeFocused();
        expect(await stored()).toEqual(before);
        await bell(2).tap();
        const read = next.getByRole("button", { name: SHELL.readNotice });
        await page.keyboard.press("Tab");
        await page.keyboard.press("Tab");
        await expect(read).toBeFocused();
        await page.keyboard.press("Enter");
        await expect.soft(read).toHaveCount(0, { timeout: 500 });
        await expect(panel).toBeFocused();
        expect.soft(await stored()).toEqual([["another", false], ["copy", true], ["first", true], ["later", false]]);
        await page.keyboard.press("Escape");
        await expect(bell(1)).toBeFocused({ timeout: 900 });
        await page.reload();
        await scale();
        await bell(1).tap();
        await expect(next.getByRole("button", { name: SHELL.readNotice })).toHaveCount(0);
        await next.getByRole("button", { name: SHELL.noticeAction(SHELL.dismissNotice, "Another trade", 1, 2), exact: true }).tap();
        await expect(rows).toHaveCount(1);
        await expect(first.getByText("x2")).toBeVisible();
        await expect(panel).toBeFocused();
        expect(await stored()).toEqual([["copy", true], ["first", true]]);
        await first.getByRole("link", { name: SHELL.openNotice }).tap();
        await expect(panel).toHaveCount(0);
        await expect(page).toHaveURL(url => url.pathname + url.search === path);
        expect(await stored()).toEqual([["copy", false], ["first", false]]);
        await page.reload();
        await scale();
        await bell(0).press("Enter");
        await expect(rows).toHaveCount(1);
        await expect(panel.getByRole("button", { name: SHELL.markAllRead })).toHaveCount(0);
        await panel.getByRole("button", { name: SHELL.clearNotices }).tap();
        await expect(panel.getByText(SHELL.noNotices)).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(bell(0)).toBeFocused();
        expect(await stored()).toEqual([]);
      });
    }
  }
});

test.describe("Simple amount and waiting controls", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const [width, size] of [[320, 200], [1280, 100]]) {
      test(`Simple amount focus and waiting actions in ${theme} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 820 });
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.goto("/trading/UnitVQ?view=simple");
        const main = page.getByRole("main");
        const amount = main.getByRole("textbox").first();
        await expect(amount).toBeVisible();
        await page.evaluate(async value => {
          document.documentElement.style.fontSize = value + "%";
          await document.fonts.ready;
        }, size);
        const buy = main.getByRole("tab", { name: SIMPLE_TRADE.buy, exact: true });
        await buy.focus();
        await page.keyboard.press("Tab");
        await expect(amount).toBeFocused();
        await page.keyboard.type("12.3");
        const ring = await amount.evaluate(el => {
          const css = getComputedStyle(el);
          return { outline: css.outline, color: css.color, shadow: css.boxShadow };
        });
        expect.soft(ring.outline).toBe(`2px solid ${ring.color}`);
        expect.soft(ring.shadow).toContain("rgba(230, 0, 122, 0.2)");
        const show = main.getByRole("button", { name: WAITING_TRADES.show });
        const text = await main.evaluate(el => getComputedStyle(el).color);
        await expect.soft(show).toHaveCSS("color", text, { timeout: 500 });
        await expect(show).toHaveCSS("text-decoration-line", "underline");
        await show.tap();
        const hide = main.getByRole("button", { name: WAITING_TRADES.hide });
        await expect.soft(hide).toHaveCSS("color", text, { timeout: 500 });
        await hide.tap();
        await expect(amount).toHaveValue("12.3");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      });
    }
  }
});

test.describe("Grouping guidance with a second failure during retry", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });

  for (const theme of ["light", "dark"]) {
    for (const [width, size, height, list] of [
      [320, 200, 720], [320, 100, 720], [1280, 100, 720], [1280, 200, 720],
      [320, 200, 640], [320, 100, 640], [320, 200, 568], [320, 100, 568],
      [320, 100, 640, TERMINAL.orderHistory], [320, 100, 640, TERMINAL.tradeHistory],
      [320, 100, 640, TERMS.funds],
    ] as const) {
      const short = (height < 720 ? ` at ${height}px high` : "") + (list ? " after choosing " + list : "");
      test(`retry keeps 1x readable in ${theme} at ${width}px and ${size}% text${short}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        let finish!: () => void;
        const pending = new Promise<void>(resolve => { finish = resolve; });
        let requests = 0;
        await page.route("**/fixture-grouped-book", async route => {
          if (++requests === 2) await pending;
          await route.fulfill({ status: 503 });
        });
        await page.clock.install();
        await page.goto("/trading/UnitVQ?view=simple&marketNotice=1&bookFixture=depth");
        await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
        const sell = main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true });
        if (width === 320) await sell.tap();
        const draft = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
        const price = draft.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
        const amount = draft.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        await price.fill("3");
        await amount.fill("8");
        const selected = main.getByRole("group", { name: HISTORY.lists })
          .getByRole("button", { name: list ?? TERMINAL.waitingTrades, exact: true });
        if (list) {
          await selected.tap();
          await expect(main.getByText(list === TERMS.funds ? FUNDS.connect : TERMINAL.coverage, { exact: true })).toBeVisible();
        }
        const group = main.getByRole("combobox", { name: TERMINAL.grouping });
        await group.selectOption("100");
        const error = main.getByText(TERMINAL.deepError);
        const hint = main.getByText(TERMINAL.deepHint);
        await expect(error).toBeVisible();
        await group.press("Tab");
        const retry = main.getByRole("button", { name: SHELL.tryAgain, exact: true });
        await expect(retry).toBeFocused();
        const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
        const close = stack.first().locator("[data-close-button]");
        await close.hover();
        await page.keyboard.press("Enter");
        await expect(retry).toBeDisabled();
        const loading = main.getByText(TERMINAL.deepLoading);
        await expect(loading).toBeVisible();
        await expect.poll(() => requests).toBe(2);
        const before = await retry.boundingBox();
        const heading = main.locator("[data-book-heading]");
        const bookBefore = await heading.boundingBox();
        // Advance the browser's retry timers, leaving the pending request,
        // notices and assertions on their real application paths.
        for (let tick = 0; tick < 12 && await stack.count() === 1; tick++) {
          await page.clock.runFor(1000);
        }
        // Keep the repeated matrix within the browser job budget. The
        // separate grouping smoke case also runs the real retry delays.
        await expect(stack.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible({ timeout: 5000 });
        await expect(stack).toHaveCount(2);
        await close.hover();
        await expect(stack.last()).toHaveAttribute("data-expanded", "true");
        await expect(retry).toBeFocused();
        expect.soft(await retry.boundingBox()).toEqual(before);
        expect.soft(await heading.boundingBox(), "the grouping row stays in place during retry").toEqual(bookBefore);
        await expect(selected).toHaveAttribute("aria-pressed", "true");
        const check = async (item: typeof retry) => {
          const clear = await item.evaluate(el => {
            const r = el.getBoundingClientRect();
            return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
              el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
          });
          expect.soft(clear, item.toString() + " remains clear of both notices").toBe(true);
        };
        const headings = async () => {
          const captions = main.locator("[data-book-heading] + div");
          await check(captions.getByText(HISTORY.tradePrice, { exact: true }));
          await check(captions.getByText(TERMINAL.size, { exact: true }));
        };
        await headings();
        if (size === 100) {
          for (const content of await stack.locator("[data-content]").all()) {
            expect.soft(await content.evaluate(el => el.scrollHeight <= el.clientHeight),
              "both standard messages fit without scrolling").toBe(true);
          }
        }
        await check(loading);
        await check(hint);
        finish();
        await expect(error).toBeVisible();
        await expect(retry).toBeEnabled();
        await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
        await expect(retry).toBeFocused();
        await close.hover();
        await expect(stack.last()).toHaveAttribute("data-expanded", "true");
        await headings();
        for (const item of [error, hint, retry, group, ...await stack.locator("[data-close-button]").all()]) await check(item);
        if (width === 320) {
          const links = page.locator("nav.sticky").getByRole("link");
          await expect(links).toHaveCount(4);
          for (const link of await links.all()) {
            await check(link);
            const rect = (await link.boundingBox())!;
            expect(rect.height).toBeGreaterThanOrEqual(48);
            expect(rect.width).toBeGreaterThanOrEqual(44);
            expect(await link.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          }
        }
        await close.tap();
        await expect(stack).toHaveCount(1);
        await close.tap();
        await expect(stack).toHaveCount(0);
        await expect(group).toHaveValue("100");
        await group.selectOption("1");
        await expect(error).toHaveCount(0);
        await expect(price).toHaveValue("3");
        await expect(amount).toHaveValue("8");
        if (width === 320) await expect(sell).toHaveAttribute("aria-pressed", "true");
        else await expect(draft.getByText(TERMINAL.active)).toBeVisible();
        await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        expect(requests).toBe(2);
      });
    }
  }
});

test.describe("Recent price recovery", () => {
  test.use({ reducedMotion: "reduce" });

  for (const theme of ["light", "dark"]) {
    for (const [width, size] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
      const pairs = theme === "light" ? (size === 100 ? 1 : 2) : (size === 100 ? 2 : 1);
      test(`missing terms stay inline with ${pairs} market options in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.goto("/trading/UnitVQ?view=simple" + (pairs === 2 ? "&pairs=2" : ""));
        await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
        const main = page.getByRole("main");
        const market = main.getByRole("combobox", { name: MARKET_SWITCH.label });
        await expect.soft(market.getByRole("option")).toHaveCount(pairs, { timeout: 700 });
        const chart = main.getByRole("region", { name: RECENT_PRICES.title });
        const retry = chart.getByRole("button", { name: RECENT_PRICES.refresh });
        const status = chart.getByRole("status");
        const notice = page.locator("[data-sonner-toast]");
        await expect(retry).toBeEnabled();
        await expect.soft(status).toHaveText(/market details.*Check prices/i, { timeout: 500 });
        await expect.soft(notice).toHaveCount(0, { timeout: 300 });
        const sell = main.getByRole("tab", { name: SIMPLE_TRADE.sell });
        await sell.click();
        const amount = main.getByRole("textbox").first();
        await amount.fill("8");
        await page.keyboard.press("Shift+Tab"); // Sell
        await page.keyboard.press("Shift+Tab"); // About these prices
        await page.keyboard.press("Shift+Tab"); // Check prices
        await expect(retry).toBeFocused();
        await expect.soft(retry).toHaveCSS("outline-width", "2px", { timeout: 400 });
        expect.soft(await retry.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          return [rect.top + 1, rect.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y)));
        })).toBe(true);
        await page.keyboard.press("Enter");
        await expect(retry).toBeEnabled();
        await expect(retry).toBeFocused();
        await expect.soft(retry).toHaveAccessibleDescription(/market details.*Check prices/i, { timeout: 500 });
        await expect(status).not.toHaveText(RECENT_PRICES.empty);
        await expect(chart.getByRole("img")).toHaveCount(0);
        await expect(market).toHaveValue("native-local:7");
        await expect(amount).toHaveValue("8");
        await expect(sell).toHaveAttribute("aria-selected", "true");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        await expect(chart).toHaveCount(0);
        await expect.soft(notice).toHaveCount(0, { timeout: 300 });
        await expect(market).toHaveValue("native-local:7");
        await main.getByRole("button", { name: TERMS.simple, exact: true }).click();
        await expect(amount).toHaveValue("8");
        await expect(sell).toHaveAttribute("aria-selected", "true");
        await expect(page.getByRole("dialog")).toHaveCount(0);
      });
    }
  }

  test("can exercise an independent temporary notice without relying on the missing terms error", async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    const message = page.locator("[data-sonner-toast]").filter({ hasText: CHART_COPY.unsupported });
    await expect(message).toBeVisible({ timeout: 1500 });
    await message.locator("[data-close-button]").press("Enter");
    await expect(message).toHaveCount(0);
  });
});

for (const [width, theme] of [[320, "dark"], [375, "light"], [1280, "light"]] as const) {
  test(`Advanced book keyboard keeps prices and overflow cues clear of navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.route("**/fixture-simple-book", route => route.fulfill({ json: {
      asks: [["201", "3"]], bids: [["100", "9007199254740993.000000000000000001"], ["3", "0.125"]],
    } }));
    await page.goto("/trading/UnitVQ?view=simple&bookFixture=1");
    const scale = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const best = main.getByRole("button", { name: TERMINAL.useBid("100", "VQ"), exact: true });
    const second = main.getByRole("button", { name: TERMINAL.useBid("3", "VQ"), exact: true });
    await expect(best).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await main.getByRole("combobox", { name: TERMINAL.grouping }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const clear = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return [rect.top + 2, rect.bottom - 2].every(y => el.contains(document.elementFromPoint(rect.left + 6, y)));
    };
    const below = main.getByText("Scroll bids down", { exact: true });
    const above = main.getByText("Scroll bids up", { exact: true });
    for (const key of ["Tab", "ArrowDown", "ArrowUp"]) {
      if (key !== "Tab") await page.keyboard.press(key);
      const current = key === "ArrowDown" ? second : best;
      await expect(current).toBeFocused();
      await expect.soft.poll(() => current.evaluate(clear), { message: key + " price", timeout: 500 }).toBe(true);
      if (width !== 375) {
        const cue = key === "ArrowDown" ? above : below;
        await expect.soft(cue).toBeInViewport({ ratio: 0.99, timeout: 500 });
        if (await cue.count()) expect.soft(await cue.evaluate(clear), key + " cue").toBe(true);
      } else await expect(main.getByText(/Scroll bids/)).toHaveCount(0);
    }
    await scale.evaluate(el => { el.textContent = ""; });
    await expect(main.getByText(/Scroll bids/)).toHaveCount(0);
    await expect(best).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

for (const [side, theme] of [["buy", "light"], ["sell", "dark"]]) {
  test(`Advanced sizing under a market notice keeps the unknown balance and shares readable on ${side}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const notice = page.locator('[data-sonner-toast][data-front="true"][data-removed="false"]').first();
    await expect(notice).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (side === "sell") await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).press("Enter");
    const form = main.getByRole("group", { name: side === "buy" ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
    const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
    const price = form.getByRole("textbox", { name: label });
    const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
    const expiry = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
    await price.fill("0.80");
    await amount.fill("8");
    await expiry.selectOption("1h");
    await duration.focus();
    await form.getByText(label, { exact: true }).evaluate(async el => {
      window.scrollBy(0, el.getBoundingClientRect().top - 72);
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
    const available = form.getByText(ORDER_OPTIONS.available, { exact: true });
    const value = available.locator("..").getByText(ORDER_OPTIONS.unknown, { exact: true });
    const buttons = form.getByRole("group", { name: ORDER_OPTIONS.share }).getByRole("button");
    const slider = form.getByRole("slider", { name: ORDER_OPTIONS.share });
    await expect(buttons).toHaveCount(4);
    for (const control of [...await buttons.all(), slider]) await expect(control).toBeDisabled();
    const box = (await notice.boundingBox())!;
    for (const target of [available, value, ...await buttons.all(), slider]) {
      const r = (await target.boundingBox())!;
      const overlap = Math.min(r.y + r.height, box.y + box.height) - Math.max(r.y, box.y);
      const crosses = r.x < box.x + box.width && box.x < r.x + r.width;
      expect.soft(crosses && overlap > 0, target.toString() + " covered by the notice").toBe(false);
    }
    await expect(duration).toBeFocused();
    await expect(notice).toBeVisible();
    await expect(price).toHaveValue("0.80");
    await expect(amount).toHaveValue("8");
    await expect(expiry).toHaveValue("1h");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test.describe("Advanced sizing under a market notice", () => {
  test.use({ reducedMotion: "reduce" });
  for (const [side, theme, width, size, balance] of [
    ["buy", "dark", 320, 100, "funded"], ["sell", "light", 320, 100, "funded"],
    ["sell", "dark", 320, 200, "funded"], ["buy", "light", 320, 200, "zero"],
    ["buy", "light", 1280, 100, "funded"], ["sell", "dark", 1280, 200, "funded"],
    ["sell", "light", 1280, 100, "zero"], ["buy", "dark", 1280, 200, "funded"],
  ] as const) {
    test(`${side} ${balance} shortcuts in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1&sizingBalance=" + balance);
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const notice = page.locator('[data-sonner-toast][data-front="true"][data-removed="false"]').first();
      const close = notice.locator("[data-close-button]");
      const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
      await expect(warning).toBeVisible();
      await expect(close).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const buy = side === "buy";
      if (!buy && width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
      const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
      const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
      const price = form.getByRole("textbox", { name: label });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
      const expiry = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
      await price.fill("0.80");
      await amount.fill("8");
      await expiry.selectOption("1h");
      await duration.focus();
      const available = form.getByText(ORDER_OPTIONS.available, { exact: true });
      const value = available.locator("..").locator("span").last();
      const buttons = form.getByRole("group", { name: ORDER_OPTIONS.share }).getByRole("button");
      const slider = form.getByRole("slider", { name: ORDER_OPTIONS.share });
      const funded = balance === "funded";
      await expect(value).toHaveText((funded ? "40" : "0") + (buy ? " VQ" : " Unit"), { timeout: 700 });
      await expect(buttons).toHaveCount(4);
      for (const target of [...await buttons.all(), slider]) await expect(target).toBeEnabled({ enabled: funded });
      // At larger text scroll to the balance, as a trader checking their size would.
      const anchor = size === 200 ? available : form.getByText(label, { exact: true });
      await anchor.evaluate(async el => {
        window.scrollBy(0, el.getBoundingClientRect().top - Math.max(72, document.querySelector("header")!.getBoundingClientRect().bottom + 12));
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      const clear = (el: Element) => {
        const r = el.getBoundingClientRect();
        return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
          el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
      };
      for (const target of [available, value, ...await buttons.all(), slider, close]) {
        expect.soft(await target.evaluate(clear), target.toString() + " visible while reading the balance").toBe(true);
      }
      if (funded) {
        const half = buttons.nth(1);
        await half.click();
        await expect(amount).toHaveValue(buy ? "25" : "20");
        await expect(slider).toHaveAttribute("aria-valuetext", "50%");
        for (const control of [buttons.nth(2), buttons.last(), slider]) {
          await page.keyboard.press("Tab");
          await expect(control).toBeFocused();
          expect.soft(await control.evaluate(clear), "keyboard sizing target").toBe(true);
        }
        await page.keyboard.press("ArrowRight");
        await expect(slider).toHaveAttribute("aria-valuetext", "51%");
        await expect(amount).toHaveValue(buy ? "25.5" : "20.4");
      }
      await expect(close).toBeVisible();
      await close.click();
      await expect(notice).toHaveCount(0);
      await expect(price).toHaveValue("0.80");
      await expect(amount).toHaveValue(funded ? buy ? "25.5" : "20.4" : "8");
      await expect(expiry).toHaveValue("1h");
      await expect(duration).toHaveValue("gtc");
      await expect(warning).toBeVisible();
      await expect(page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

for (const [side, theme, size] of [["buy", "dark", 100], ["sell", "light", 200]] as const) {
  test(`Advanced sizing under a market notice keeps ${side} controls clear during a second failure at ${size}%`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1&sizingBalance=funded");
    await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const buy = side === "buy";
    const sideButton = main.getByRole("button", { name: buy ? SIMPLE_TRADE.buy : SIMPLE_TRADE.sell, exact: true });
    if (!buy) await sideButton.click();
    const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
    const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    const expiry = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
    await price.fill("0.80");
    await expiry.selectOption("1h");
    await amount.fill("8");
    const available = form.getByText(ORDER_OPTIONS.available, { exact: true });
    const choices = form.getByRole("group", { name: ORDER_OPTIONS.share });
    const slider = form.getByRole("slider", { name: ORDER_OPTIONS.share });
    const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
    const front = stack.first().locator("[data-close-button]");
    await front.hover();
    for (let tick = 0; tick < 12 && await stack.count() === 1; tick++) await page.clock.runFor(1000);
    await expect(stack.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
    await expect(stack).toHaveCount(2);
    await available.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 72));
    await front.hover();
    await expect(stack.last()).toHaveAttribute("data-expanded", "true");
    const check = async () => {
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      for (const item of [available, ...await choices.getByRole("button").all(), slider, ...await stack.locator("[data-close-button]").all()]) {
        expect.soft(await item.evaluate(el => {
          const r = el.getBoundingClientRect();
          return [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        }), item.toString() + " clear while the stack is open").toBe(true);
      }
    };
    await check();
    const total = form.getByText(ORDER_OPTIONS.limitValue, { exact: true });
    const footer = (await stack.last().boundingBox())!;
    expect.soft((await total.boundingBox())!.y, "expanded notices end before the total").toBeGreaterThanOrEqual(footer.y + footer.height);
    await expect(total.locator("..")).toContainText("6.4 VQ");
    const half = choices.getByRole("button", { name: "50%" });
    const target = (await half.boundingBox())!;
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
    await page.mouse.down();
    const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
    await warning.evaluate(node => node.setAttribute("hidden", ""));
    await expect(warning).toBeHidden();
    expect.soft(await half.boundingBox()).toEqual(target);
    await page.mouse.up();
    await expect(amount).toHaveValue(buy ? "25" : "20");
    await front.hover();
    await check();
    await front.click();
    await expect(stack).toHaveCount(1);
    await front.press("Enter");
    await expect(stack).toHaveCount(0);
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    const lastY = (await slider.boundingBox())!;
    const totalY = (await total.boundingBox())!.y;
    expect.soft(totalY - lastY.y - lastY.height, "release the reserved space").toBeLessThanOrEqual(12 * size / 100 + 1);
    await expect(sideButton).toHaveAttribute("aria-pressed", "true");
    await expect(price).toHaveValue("0.80");
    await expect(expiry).toHaveValue("1h");
    await expect(slider).toHaveAttribute("aria-valuetext", "50%");
    await expect(amount).toHaveValue(buy ? "25" : "20");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

for (const [side, theme] of [["buy", "light"], ["sell", "dark"]]) {
  test(`Advanced duration guidance under a market notice stays readable at double text on ${side}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const notice = page.locator('[data-sonner-toast][data-front="true"][data-removed="false"]').first();
    await expect(notice).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (side === "sell") await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).press("Enter");
    const form = main.getByRole("group", { name: side === "buy" ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
    const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
    const price = form.getByRole("textbox", { name: label });
    const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
    const expiry = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
    await price.fill("0.80");
    await amount.fill("8");
    await expiry.selectOption("1h");
    await price.press("Tab");
    await expect(duration).toBeFocused();
    await form.getByText(label, { exact: true }).evaluate(async el => {
      window.scrollBy(0, el.getBoundingClientRect().top - 72);
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
    const explanation = form.getByText(ORDER_OPTIONS.tifHelp.gtc, { exact: true });
    await expect(duration).toHaveAccessibleDescription(ORDER_OPTIONS.tifHelp.gtc);
    await expect(expiry).toHaveAccessibleDescription(ORDER_OPTIONS.expiresHelp);
    await expect(explanation).toBeVisible();
    const lines = () => explanation.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return Array.from(range.getClientRects(), rect => ({
        top: rect.top, bottom: rect.bottom,
        readable: [rect.left + 1, rect.left + rect.width / 2, rect.right - 1].every(x =>
          el.contains(document.elementFromPoint(x, rect.top + rect.height / 2))),
      }));
    });
    const before = await lines();
    expect(before.length).toBeGreaterThan(1);
    expect.soft(before.filter(line => !line.readable), "covered lines of the selected duration").toEqual([]);
    await expect(duration).toBeFocused();
    // Font metrics vary across operating systems. Exercise the five-line
    // height seen on hosted Chromium even with a more compact local font.
    const helpBox = await explanation.evaluate(async el => {
      el.style.minHeight = "5rem";
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return el.getBoundingClientRect().bottom;
    });
    expect.soft((await notice.boundingBox())!.y, "five-line duration remains clear").toBeGreaterThanOrEqual(helpBox);
    await explanation.evaluate(el => el.style.removeProperty("min-height"));
    // Tab to Post only before dismissing. The checkbox can be inside
    // the viewport but still hidden behind the sticky navigation.
    const post = form.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly });
    await page.keyboard.press("Tab");
    await expect(post).toBeFocused();
    const postLabel = post.locator("xpath=ancestor::label");
    const nav = page.locator("nav.sticky");
    const postBox = (await postLabel.boundingBox())!;
    expect.soft(postBox.y + postBox.height, "Post only above navigation").toBeLessThanOrEqual((await nav.boundingBox())!.y);
    expect.soft(await post.evaluate(el => {
      const r = el.getBoundingClientRect();
      return [r.top, r.bottom - 1].every(y => document.elementFromPoint(r.left + r.width / 2, y) === el);
    }), "focused checkbox unobstructed").toBe(true);
    await page.keyboard.press("Shift+Tab");
    await expect(duration).toBeFocused();
    expect.soft((await lines()).filter(line => !line.readable)).toEqual([]);
    await expect(notice).toBeVisible();
    await notice.locator("[data-close-button]").click();
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    expect((await lines()).filter(line => !line.readable)).toEqual([]);
    await expect(duration).toHaveValue("gtc");
    await expect(price).toHaveValue("0.80");
    await expect(amount).toHaveValue("8");
    await expect(expiry).toHaveValue("1h");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test.describe("Advanced duration guidance under a market notice", () => {
  test.use({ reducedMotion: "reduce" });
  for (const [side, theme, width, size, stacked] of [
    ["buy", "dark", 320, 100, true], ["sell", "light", 320, 200, true],
    ["buy", "dark", 320, 200, false], ["sell", "light", 320, 100, false],
    ["buy", "light", 1280, 100, false], ["sell", "dark", 1280, 200, true],
    ["sell", "dark", 1280, 100, false], ["buy", "light", 1280, 200, false],
  ] as const) {
    test(`${side} in ${theme} at ${width}px and ${size}% with ${stacked ? "two notices" : "one notice"}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
      await expect(warning).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const buy = side === "buy";
      const choice = main.getByRole("button", { name: buy ? SIMPLE_TRADE.buy : SIMPLE_TRADE.sell, exact: true });
      if (!buy && width === 320) await choice.click();
      const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
      const post = form.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly });
      const expiry = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
      await price.fill("0.80");
      await amount.fill("8");
      const notices = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = notices.first().locator("[data-close-button]");
      await close.hover();
      if (stacked) {
        for (let tick = 0; tick < 12 && await notices.count() === 1; tick++) await page.clock.runFor(1000);
        await expect(notices.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
      }
      // Read each option with its own explanation, including when the full
      // form is taller than the space between the header and navigation.
      const read = async (control: typeof duration, help: string) => {
        await expect(control).toHaveAccessibleDescription(help);
        const label = control.locator("xpath=ancestor::label");
        await label.evaluate(el => {
          const top = Math.max(72, document.querySelector("header")!.getBoundingClientRect().bottom + 12);
          window.scrollBy(0, el.getBoundingClientRect().top - top);
        });
        await close.hover();
        await expect(notices).toHaveCount(stacked ? 2 : 1);
        if (stacked) await expect(notices.last()).toHaveAttribute("data-expanded", "true");
        await page.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        const clear = (el: Element) => {
          const r = el.getBoundingClientRect();
          return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
            el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        };
        for (const target of [label, control, form.getByText(help, { exact: true }), ...await notices.locator("[data-close-button]").all()]) {
          expect.soft(await target.evaluate(clear), target.toString() + " clear when reading " + help).toBe(true);
        }
      };

      const checkHistory = async () => {
        const lists = main.getByRole("group", { name: HISTORY.lists });
        const waiting = lists.getByRole("button", { name: TERMINAL.waitingTrades, exact: true });
        await expect(waiting).toHaveAttribute("aria-pressed", "true");
        const tabs = lists.getByRole("button");
        await expect(tabs).toHaveCount(4);
        for (const tab of await tabs.all()) {
          const covered = await tab.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return Array.from(range.getClientRects()).flatMap(r => {
              const y = r.top + r.height / 2;
              const hit = document.elementFromPoint(r.left + r.width / 2, y);
              return hit?.closest("[data-sonner-toast]") ? [y] : [];
            });
          });
          expect.soft(covered, (await tab.innerText()) + " stays clear of market messages").toEqual([]);
        }
        await expect(price).toHaveValue("0.80");
        await expect(amount).toHaveValue("8");
      };
      for (const key of ["ioc", "fok", "gtc"] as const) {
        await duration.selectOption(key);
        await duration.focus();
        await read(duration, ORDER_OPTIONS.tifHelp[key]);
        if (width === 1280 && key === "gtc") await checkHistory();
        await expect(duration).toBeFocused();
        await expect(duration.locator("..")).toHaveCSS("outline-style", "solid");
        await expect(post).toBeEnabled({ enabled: key === "gtc" });
        await expect(expiry).toBeEnabled({ enabled: key === "gtc" });
      }
      await duration.press("Tab");
      await expect(post).toBeFocused();
      await page.keyboard.press("Space");
      await read(post, ORDER_OPTIONS.postOnlyHelp);
      const checkAmount = async (option: string) => {
        const label = form.getByText(TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit"), { exact: true });
        await expect(amount).toHaveValue("8");
        for (const field of [label, amount]) {
          const clear = await field.evaluate(el => {
            const r = el.getBoundingClientRect();
            return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
              el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
          });
          expect.soft(clear, field.toString() + " readable above navigation beside " + option).toBe(true);
          const overlaps = await field.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const cards = document.querySelectorAll('[data-sonner-toast][data-visible="true"][data-removed="false"]');
            return Array.from(cards).flatMap(card => {
              const box = card.getBoundingClientRect();
              const top = Math.max(rect.top, box.top);
              const bottom = Math.min(rect.bottom, box.bottom);
              return top < bottom && rect.left < box.right && rect.right > box.left ? [[top, bottom]] : [];
            });
          });
          expect.soft(overlaps, field.toString() + " stays clear while reading " + option).toEqual([]);
        }
      };
      await checkAmount(ORDER_OPTIONS.postOnly);
      if (width === 1280) await checkHistory();
      const instruction = (await form.getByText(ORDER_OPTIONS.postOnlyHelp, { exact: true }).boundingBox())!;
      for (const item of await notices.all()) {
        const box = (await item.boundingBox())!;
        expect.soft(box.x >= instruction.x + instruction.width || box.x + box.width <= instruction.x ||
          box.y + box.height <= instruction.y || box.y >= instruction.y + instruction.height,
        "all lines of Post only stay clear").toBe(true);
      }
      // Scroll to the history choices under the sticky header while the
      // draft is still unsent and the notice stack remains available.
      if (width === 1280) {
        const lists = main.getByRole("group", { name: HISTORY.lists });
        await lists.evaluate(el => {
          const edge = document.querySelector("header")!.getBoundingClientRect().bottom;
          window.scrollBy(0, el.getBoundingClientRect().top - edge - 24);
        });
        await close.hover();
        await expect(notices).toHaveCount(stacked ? 2 : 1);
        if (stacked) await expect(notices.last()).toHaveAttribute("data-expanded", "true");
        await page.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        await checkHistory();
        for (const tab of await lists.getByRole("button").all()) {
          expect.soft(await tab.evaluate(el => {
            const r = el.getBoundingClientRect();
            return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
              el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
          }), (await tab.innerText()) + " reachable below the header").toBe(true);
        }
      }
      await expiry.selectOption("1h");
      await expiry.focus();
      await read(expiry, ORDER_OPTIONS.expiresHelp);
      await checkAmount(ORDER_OPTIONS.expires);
      const sizing = form.locator("[data-order-sizing]");
      const controls = (await sizing.boundingBox())!;
      for (const notice of await notices.all()) {
        const box = (await notice.boundingBox())!;
        expect.soft(box.x >= controls.x + controls.width || box.x + box.width <= controls.x ||
          box.y + box.height <= controls.y || box.y >= controls.y + controls.height,
        "the notices clear the balance and sizing controls beside Expires").toBe(true);
      }
      const target = (await close.boundingBox())!;
      const nav = await page.locator("nav.sticky").boundingBox();
      const last = (await notices.last().boundingBox())!;
      expect(last.y + last.height).toBeLessThanOrEqual(nav?.y ?? 720);
      await page.mouse.down();
      await warning.evaluate(el => el.setAttribute("hidden", ""));
      await expect(warning).toBeHidden();
      expect(await close.boundingBox()).toEqual(target);
      await page.mouse.up();
      await expect(notices).toHaveCount(stacked ? 1 : 0);
      if (stacked) await close.press("Enter");
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
      await expect(price).toHaveValue("0.80");
      await expect(amount).toHaveValue("8");
      await expect(duration).toHaveValue("gtc");
      await expect(post).toBeChecked();
      await expect(expiry).toHaveValue("1h");
      if (width === 320) await expect(choice).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

for (const [side, theme] of [["buy", "light"], ["sell", "dark"]]) {
  test(`Advanced chart status during market notices stays readable while editing ${side} at double text`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const notice = page.locator('[data-sonner-toast][data-front="true"][data-removed="false"]').first();
    const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
    await expect(warning).toBeVisible();
    await expect(notice).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const form = main.getByRole("group", { name: side === "buy" ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
    const label = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
    const price = form.getByRole("textbox", { name: label });
    const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
    await price.fill("0.80");
    await amount.fill("8");
    await price.press("Tab");
    await expect(duration).toBeFocused();
    // Centre the actual inputs. Including the caption shifts the chart
    // down and a line-centre hit test can miss a partly covered first line.
    await duration.evaluate((el, start) => {
      const top = document.querySelector("header")!.getBoundingClientRect().bottom;
      const middle = (el.getBoundingClientRect().bottom + start.getBoundingClientRect().top) / 2;
      window.scrollBy(0, middle - (top + innerHeight) / 2);
    }, await price.elementHandle());
    const status = main.getByRole("status").filter({ hasText: CHART_COPY.unconfigured });
    await expect(status).toBeVisible();
    const obstructed = () => status.evaluate(async el => {
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const range = document.createRange();
      range.selectNodeContents(el);
      return Array.from(range.getClientRects()).filter(r =>
        [r.left + 1, r.left + r.width / 2, r.right - 1].some(x =>
          !el.contains(document.elementFromPoint(x, r.top + r.height / 2))))
        .map(r => [r.top, r.bottom]);
    });
    const clear = async (phase: string) => {
      expect.soft(await obstructed(), phase).toEqual([]);
      const message = (await notice.boundingBox())!;
      const text = (await status.boundingBox())!;
      const overlap = Math.min(message.y + message.height, text.y + text.height) - Math.max(message.y, text.y);
      const crosses = text.x < message.x + message.width && message.x < text.x + text.width;
      expect.soft(crosses && overlap > 0, phase + " clears the whole status").toBe(false);
    };
    await clear("chart guidance during the warning");
    await warning.evaluate(el => el.setAttribute("hidden", ""));
    await expect(warning).toBeHidden();
    await clear("chart guidance on recovery");
    await expect(duration).toBeFocused();
    await notice.locator("[data-close-button]").click();
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    expect(await obstructed()).toEqual([]);
    await expect(status).toHaveText(CHART_COPY.unconfigured);
    await expect(price).toHaveValue("0.80");
    await expect(amount).toHaveValue("8");
    await expect(form.getByText(TERMINAL.active)).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test.describe("Recovered candles with gaps during market notices", () => {
  test.use({ reducedMotion: "reduce" });
  for (const width of [320, 768, 1280]) for (const size of [100, 200]) for (const theme of ["dark", "light"]) {
    const stacked = (size === 200) === (theme === "light");
    test(`${width}px in ${theme} at ${size}% with ${stacked ? "two messages" : "one message"}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : width === 768 ? 720 : 800 });
      await page.addInitScript(() => {
        const paint = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (...args) {
          if (/^\d+\.\d+$/.test(args[0]) && this.textBaseline === "middle" && this.textAlign === "left") {
            const metrics = this.measureText(args[0]);
            const top = args[2] - metrics.actualBoundingBoxAscent;
            const bottom = args[2] + metrics.actualBoundingBoxDescent;
            this.canvas.dataset.priceTick = args[0];
            if (top < -1 || bottom > this.canvas.clientHeight + 1) this.canvas.dataset.cutPrice = args[0];
          }
          paint.apply(this, args);
        };
      });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      let recovered = false;
      await page.route("**/datafeed/gateway/history?**", route => recovered
        ? route.fulfill({ json: {
          s: "ok", t: [1758470400, 1758481200], o: [2, 3], h: [3, 4], l: [1, 2], c: [3, 4], v: [10, 20],
        } })
        : route.fulfill({ status: 503, body: "" }));
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1&chartFeed=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await amount.fill("5");
      const notices = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = notices.first().locator("[data-close-button]");
      await close.hover();
      if (stacked) {
        for (let tick = 0; tick < 12 && await notices.count() === 1; tick++) await page.clock.runFor(1000);
        await expect(notices.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
      }
      const retry = main.getByRole("button", { name: CHART_COPY.retry });
      await expect(retry).toHaveAccessibleDescription(CHART_COPY.failed);
      recovered = true;
      if (theme === "light") await retry.press("Enter");
      else await retry.click();
      const chart = main.getByRole("img", { name: /Unit\/VQ.*1h/ });
      await expect(chart).toBeVisible();
      const selected = main.getByRole("group", { name: CHART_COPY.interval }).getByRole("button", { pressed: true });
      const context = main.locator("[data-chart-coverage]");
      await expect(context.getByText(TRADE_VIEW.gaps)).toBeVisible();
      await expect(context.locator("time")).toHaveText("2025-09-21 16:00:00");
      await expect(chart.locator("canvas[data-price-tick]").first()).toBeVisible();
      await expect.soft(chart.locator("canvas[data-cut-price]"), "price ticks fit within the plot").toHaveCount(0, { timeout: 800 });
      const readChart = async (inset: number) => {
        await context.evaluate((el, offset) => {
          const edge = innerWidth >= 768 ? document.querySelector("header")!.getBoundingClientRect().bottom : 0;
          window.scrollBy(0, el.getBoundingClientRect().top - edge - offset);
        }, inset);
        await close.hover();
        await expect(notices).toHaveCount(stacked ? 2 : 1);
        if (stacked) await expect(notices.last()).toHaveAttribute("data-expanded", "true");
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await expect(selected).toBeFocused();
        for (const target of [context, chart]) {
          const rect = (await target.boundingBox())!;
          expect.soft(rect.y).toBeGreaterThanOrEqual(0);
          const bottom = (await page.locator("nav.sticky").boundingBox())?.y ?? page.viewportSize()!.height;
          expect.soft(rect.y + rect.height).toBeLessThanOrEqual(bottom);
          for (const message of await notices.all()) {
            const box = (await message.boundingBox())!;
            const overlaps = rect.x < box.x + box.width && box.x < rect.x + rect.width &&
              rect.y < box.y + box.height && box.y < rect.y + rect.height;
            expect.soft(overlaps, target.toString() + " behind a market message at " + page.viewportSize()!.height + "px high").toBe(false);
          }
        }
        for (const button of await notices.locator("[data-close-button]").all()) {
          expect.soft(await button.evaluate(el => {
            const rect = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
          })).toBe(true);
        }
      };
      await readChart(8);
      if (width === 1280 && size === 200 && stacked) {
        await page.setViewportSize({ width, height: 720 });
        await selected.evaluate(el => {
          const edge = document.querySelector("header")!.getBoundingClientRect().bottom;
          window.scrollBy(0, el.parentElement!.getBoundingClientRect().top - edge - 12);
        });
        await close.hover();
        await expect(notices.last()).toHaveAttribute("data-expanded", "true");
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const closes = main.getByText(CHART_COPY.closes, { exact: true });
        await expect(selected).toBeFocused();
        expect.soft(await closes.evaluate(el => {
          const r = el.getBoundingClientRect();
          return [r.top + 2, r.bottom - 2].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        }), "Candle closes stays visible with the gaps explanation").toBe(true);
      }
      if (width === 320) {
        // The two notices grow back to two lines as the viewport gets taller.
        // Leave room for a natural scroll position on both sides of the change.
        for (const height of [568, 600, 640]) {
          await page.setViewportSize({ width, height });
          await readChart(24);
        }
      }
      await close.click();
      if (stacked) await close.press("Enter");
      await expect(notices).toHaveCount(0);
      await expect(selected).toHaveText("1h");
      await main.getByText(CHART_COPY.closes, { exact: true }).press("Enter");
      const prices = main.getByRole("region", { name: /Unit\/VQ.*1h/ });
      await expect(prices.locator("dd")).toHaveText(["4 VQ", "3 VQ"]);
      await expect(prices.locator("time")).toHaveText(["2025-09-21 19:00:00", "2025-09-21 16:00:00"]);
      await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
      await expect(amount).toHaveValue("5");
    });
  }
});

test.describe("Initial Advanced price history explanation", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 720 } });
  for (const theme of ["light", "dark"]) for (const size of [100, 200]) {
    test(`unavailable history at the top in ${theme} at ${size}%`, async ({ page }) => {
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      const buy = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      const sellPrice = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const buyPrice = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      await sellPrice.fill("1.25");
      await buyPrice.fill("0.80");
      const amount = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await amount.fill("8");
      const notices = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = notices.first().locator("[data-close-button]");
      const status = main.getByRole("status").filter({ hasText: CHART_COPY.unconfigured });
      const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
      const market = main.getByRole("combobox", { name: MARKET_SWITCH.label });
      const intervals = main.getByRole("group", { name: CHART_COPY.interval });
      const reminder = main.getByText(TRADE_VIEW.drafts, { exact: true });
      await expect(status).toBeVisible();
      for (const count of [1, 2]) {
        if (count === 2) {
          for (let tick = 0; tick < 12 && await notices.count() === 1; tick++) await page.clock.runFor(1000);
          await expect(notices.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await close.hover();
        await expect(notices).toHaveCount(count);
        if (count === 2) await expect(notices.last()).toHaveAttribute("data-expanded", "true");
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        expect(await page.evaluate(() => scrollY)).toBe(0);
        const hidden = await status.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Array.from(range.getClientRects()).flatMap((line, i) => {
            const y = line.top + line.height / 2;
            return [line.left + 1, line.left + line.width / 2, line.right - 1].every(x =>
              el.contains(document.elementFromPoint(x, y))) ? [] : [i + 1];
          });
        });
        expect.soft(hidden, "covered price history lines, notice count " + count).toEqual([]);
        await expect(warning).toBeInViewport({ ratio: 1 });
        await expect(market).toHaveValue("native-local:7");
        await expect(intervals.getByRole("button")).toHaveCount(4);
        for (const target of [status, reminder, market, buyPrice, sellPrice, ...await intervals.getByRole("button").all()]) {
          const box = (await target.boundingBox())!;
          expect.soft(box.y + box.height).toBeLessThanOrEqual(720);
          for (const item of await notices.all()) {
            const card = (await item.boundingBox())!;
            const overlaps = card.x < box.x + box.width && box.x < card.x + card.width &&
              card.y < box.y + box.height && box.y < card.y + card.height;
            expect.soft(overlaps, target.toString() + " behind a market message").toBe(false);
          }
        }
        for (const button of await notices.locator("[data-close-button]").all()) {
          expect.soft(await button.evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
          })).toBe(true);
        }
        await expect(main.getByRole("img", { name: /Unit\/VQ/ })).toHaveCount(0);
        await expect(amount).toHaveValue("8");
        await expect(buy.getByText(TERMINAL.active)).toBeVisible();
      }
      await intervals.getByRole("button", { name: "1D" }).press("Enter");
      await expect(intervals.getByRole("button", { pressed: true })).toHaveText("1D");
      await expect(status).toHaveText(CHART_COPY.unconfigured);
      await close.click();
      await close.press("Enter");
      await expect(notices).toHaveCount(0);
      await expect(sellPrice).toHaveValue("1.25");
      await expect(buyPrice).toHaveValue("0.80");
      await expect(amount).toHaveValue("8");
      await expect(buy.getByText(TERMINAL.active)).toBeVisible();
    });
  }
});

test.describe("Advanced chart status during market notices", () => {
  test.use({ reducedMotion: "reduce" });
  for (const [width, size, theme, stacked] of [
    [320, 100, "light", true], [320, 200, "dark", false],
    [320, 200, "light", true], [320, 100, "dark", false],
    [1280, 100, "dark", true], [1280, 200, "light", false],
    [1280, 200, "dark", true], [1280, 100, "light", false],
  ] as const) {
    test(`price history recovery at ${width}px in ${theme} with ${size}% text and ${stacked ? "two messages" : "one message"}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      let fail!: () => void;
      const pending = new Promise<void>(resolve => { fail = resolve; });
      let recovered = false;
      await page.route("**/datafeed/gateway/history?**", async route => {
        if (!recovered) {
          await pending;
          return route.fulfill({ status: 503, body: "" });
        }
        return route.fulfill({ json: {
          s: "ok", t: [1758470400, 1758474000], o: [2, 3], h: [3, 4], l: [1, 2], c: [3, 4], v: [10, 20],
        } });
      });
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1&chartFeed=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
      await expect(warning).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const loading = main.getByRole("status").filter({ hasText: CHART_COPY.loading });
      await expect(loading).toBeVisible({ timeout: 1200 });
      const intervals = main.getByRole("group", { name: CHART_COPY.interval });
      const selected = intervals.getByRole("button", { pressed: true });
      const sell = main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true });
      if (width === 320) await sell.press("Enter");
      const form = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await price.fill("0.80");
      await amount.fill("8");
      const notices = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = notices.first().locator("[data-close-button]");
      await close.hover();
      if (stacked) {
        for (let tick = 0; tick < 12 && await notices.count() === 1; tick++) await page.clock.runFor(1000);
        await expect(notices.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
      }
      const read = async (targets: typeof loading[]) => {
        if (stacked) {
          await close.hover();
          await expect(notices.last()).toHaveAttribute("data-expanded", "true");
        }
        await page.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        await expect(notices).toHaveCount(stacked ? 2 : 1);
        for (const target of [...targets, ...await notices.locator("[data-close-button]").all()]) {
          const visible = await target.evaluate(el => {
            const r = el.getBoundingClientRect();
            return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
              el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
          });
          expect.soft(visible, target.toString() + " unobstructed").toBe(true);
        }
      };
      // A desktop reader can see the status alongside the order. Scroll
      // back to the interval controls on a single-column screen.
      await (width === 320 ? intervals : loading).evaluate(el => {
        // Leave room above the single loading line for the taller error.
        const top = innerWidth >= 1024 ? document.querySelector("header")!.getBoundingClientRect().bottom + 92 : 8;
        window.scrollBy(0, el.getBoundingClientRect().top - top);
      });
      await close.hover();
      await read(width === 320 ? [intervals, loading] : [loading]);
      const waiting = main.getByRole("button", { name: TERMINAL.waitingTrades, exact: true });
      const separate = async (target: typeof waiting) => {
        const r = (await target.boundingBox())!;
        for (const item of await notices.all()) {
          const box = (await item.boundingBox())!;
          const across = r.x < box.x + box.width && box.x < r.x + r.width;
          const overlap = Math.min(r.y + r.height, box.y + box.height) - Math.max(r.y, box.y);
          expect.soft(across && overlap > 0, target.toString() + " overlaps a market message").toBe(false);
        }
      };
      await expect(waiting).toHaveAttribute("aria-pressed", "true");
      await separate(waiting);
      const chart = main.getByRole("img", { name: /Unit\/VQ/ });
      await expect(chart).toHaveCount(0);
      fail();
      const error = main.getByRole("alert").filter({ hasText: CHART_COPY.failed });
      const retry = main.getByRole("button", { name: CHART_COPY.retry, exact: true });
      await expect(error).toBeVisible();
      await expect(retry).toHaveAccessibleDescription(CHART_COPY.failed);
      const recovery = await retry.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const box = el.getBoundingClientRect();
        return {
          font: parseFloat(getComputedStyle(el).fontSize),
          height: box.height,
          width: box.width,
          fits: el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight &&
            Array.from(range.getClientRects()).every(line =>
              line.left >= box.left && line.right <= box.right && line.top >= box.top && line.bottom <= box.bottom),
        };
      });
      expect.soft(recovery.font, "Try again follows the reader's text size").toBeGreaterThanOrEqual(13 * size / 100);
      expect.soft(recovery.height).toBeGreaterThanOrEqual(44);
      expect.soft(recovery.width).toBeGreaterThanOrEqual(44);
      expect.soft(recovery.fits, "all lines of Try again fit inside the button").toBe(true);
      await expect(loading).toHaveCount(0);
      await expect(chart).toHaveCount(0);
      await read([error, retry]);
      await separate(waiting);
      await retry.focus();
      await read([error, retry]);
      recovered = true;
      if (theme === "light") {
        await retry.hover();
        const point = await retry.boundingBox();
        await page.mouse.down();
        await warning.evaluate(el => el.setAttribute("hidden", ""));
        await expect(warning).toBeHidden();
        expect(await retry.boundingBox()).toEqual(point);
        await page.mouse.up();
      } else await page.keyboard.press("Enter");
      await expect(chart).toBeVisible({ timeout: 1500 });
      await expect(selected).toBeFocused();
      await expect(waiting).toHaveAttribute("aria-pressed", "true");
      await expect(error).toHaveCount(0);
      await expect(retry).toHaveCount(0);
      await intervals.evaluate(el => el.scrollIntoView({ block: "center" }));
      await read([intervals, selected]);
      const reminder = main.getByText(TRADE_VIEW.drafts, { exact: true });
      await expect(reminder).toBeVisible();
      const covered = await reminder.evaluate(el => {
        const lines = document.createRange();
        lines.selectNodeContents(el);
        const cards = document.querySelectorAll('[data-sonner-toast][data-visible="true"][data-removed="false"]');
        return Array.from(lines.getClientRects()).flatMap((line, index) => {
          const y = line.top + line.height / 2;
          if (y < 0 || y >= innerHeight) return [];
          return Array.from(cards).some(card => {
            const box = card.getBoundingClientRect();
            return box.top <= y && y < box.bottom && box.left < line.right && box.right > line.left;
          }) ? [index + 1] : [];
        });
      });
      expect.soft(covered, "market notices leave the draft reminder readable after chart recovery").toEqual([]);
      await expect(selected).toBeFocused();
      const view = main.getByRole("button", { name: TERMS.advanced, exact: true });
      await expect(view).toHaveAttribute("aria-pressed", "true");
      if (width === 320) {
        const coverage = main.locator("[data-chart-coverage]");
        const nav = page.locator("nav.sticky");
        await read([view, reminder, coverage, nav]);
        await separate(reminder);
        await separate(coverage);
        for (const interval of await intervals.getByRole("button").all()) {
          const rect = (await interval.boundingBox())!;
          expect.soft(rect.width).toBeGreaterThanOrEqual(44);
          expect.soft(rect.height).toBeGreaterThanOrEqual(44);
        }
        // When the whole set cannot fit, scroll through the switch and
        // explanation, then the price context, without dismissing either card.
        await page.setViewportSize({ width, height: 568 });
        for (const section of [view, reminder, intervals]) {
          await section.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 8));
          await read(section === intervals ? [intervals, coverage, nav] : [section, nav]);
          await separate(section);
          await expect(selected).toBeFocused();
        }
        for (const [height, inset] of [[568, 24], [568, 48], [640, 96]]) {
          await page.setViewportSize({ width, height });
          await reminder.evaluate((el, y) => window.scrollBy(0, el.getBoundingClientRect().top - y), inset);
          await read([reminder, intervals, nav]);
          await separate(reminder);
          await expect(selected).toBeFocused();
        }
        await page.setViewportSize({ width, height: 720 });
      }
      // Bring the recovered bars into view. Where the plot and stack fit
      // together, neither should cover the other or the first history tab.
      await intervals.evaluate(el => {
        const top = innerWidth >= 768 ? document.querySelector("header")!.getBoundingClientRect().bottom + 12 : 8;
        window.scrollBy(0, el.getBoundingClientRect().top - top);
      });
      await read([intervals, main.getByText(TRADE_VIEW.firstPrice, { exact: true })]);
      await separate(waiting);
      if (width === 320) {
        // The first price and plot should both be legible on recovery.
        // On a shorter phone scroll past the intervals without losing focus.
        const context = main.locator("[data-chart-coverage]");
        await separate(chart);
        await page.setViewportSize({ width, height: 568 });
        await context.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 8));
        await read([context, chart, page.locator("nav.sticky")]);
        // Resizing the notices above the chart must not scroll the first
        // price out of view after the reader has lined it up.
        expect.soft((await context.boundingBox())!.y, "first price stays below the top edge").toBeGreaterThanOrEqual(0);
        await separate(context);
        await separate(chart);
        await expect(selected).toBeFocused();
        await expect(context.locator("time")).toHaveAttribute("datetime", "2025-09-21T16:00:00.000Z");
        await page.setViewportSize({ width, height: 720 });
        await intervals.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 8));
        await read([intervals, context]);
      }
      const plot = (await chart.boundingBox())!;
      const bottom = (await page.locator("nav.sticky").boundingBox())?.y ?? 720;
      const stackStart = (await notices.first().boundingBox())!.y;
      const stackEnd = (await notices.last().boundingBox())!;
      if (plot.y + plot.height + stackEnd.y + stackEnd.height - stackStart + 16 <= bottom)
        await separate(chart);
      const disclosure = main.getByText(CHART_COPY.closes, { exact: true });
      const prices = main.getByRole("region", { name: /Unit\/VQ.*1h/ });
      await expect(prices).toHaveCount(0);
      await expect(selected).toBeFocused();
      // On desktop both messages can hide this label even when the whole plot fits.
      if (width === 1280) {
        await read([disclosure]);
        await separate(disclosure);
        const box = (await disclosure.boundingBox())!;
        expect.soft(box.height).toBeGreaterThanOrEqual(44);
        expect.soft(plot.height).toBeGreaterThanOrEqual(Math.max(180, 8 * 16 * size / 100));
        // A pointer user has not tabbed to the summary to move the messages.
        await disclosure.click({ timeout: 2000 });
        await expect(prices.locator("dd")).toHaveText(["4 VQ", "3 VQ"]);
        await expect(prices.locator("time").first()).toHaveText("2025-09-21 17:00:00");
        await prices.evaluate(el => el.scrollIntoView({ block: "center" }));
        await read([prices.getByText(CHART_COPY.start, { exact: true }), prices.locator("time").first(), prices.locator("dd").first()]);
        await disclosure.click({ timeout: 2000 });
        await expect(prices).toHaveCount(0);
      }
      await intervals.getByRole("button").last().focus();
      await page.keyboard.press("Tab");
      await expect(chart.getByRole("link")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(disclosure).toBeFocused();
      await read([disclosure]);
      if (theme === "dark") await page.keyboard.press("Enter");
      else await disclosure.click({ timeout: 2000 });
      await expect(prices.locator("dd")).toHaveText(["4 VQ", "3 VQ"]);
      await expect(prices.getByText(CHART_COPY.start, { exact: true })).toBeVisible();
      await expect(prices.locator("time")).toHaveText(["2025-09-21 17:00:00", "2025-09-21 16:00:00"]);
      await page.keyboard.press("Tab");
      await expect(prices).toBeFocused();
      await read([prices.getByText(CHART_COPY.start, { exact: true }), prices.locator("dd").first()]);
      await page.keyboard.press("Shift+Tab");
      await expect(disclosure).toBeFocused();
      await page.keyboard.press("Space");
      await expect(prices).toHaveCount(0);
      await expect(selected).toHaveText("1h");
      await expect(chart).toBeVisible();
      await expect(notices).toHaveCount(stacked ? 2 : 1);
      await expect(main.getByRole("combobox", { name: TERMINAL.grouping })).toBeEnabled();
      await close.hover();
      const pressed = await close.boundingBox();
      await page.mouse.down();
      await page.evaluate(() => window.dispatchEvent(new Event("resize")));
      expect(await close.boundingBox()).toEqual(pressed);
      await page.mouse.up();
      if (stacked) await close.press("Enter");
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
      await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
      await expect(price).toHaveValue("0.80");
      await expect(amount).toHaveValue("8");
      if (width === 320) await expect(sell).toHaveAttribute("aria-pressed", "true");
      else await expect(form.getByText(TERMINAL.active)).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

function renderedWords(el: Element) {
  const text = el.firstChild!;
  const range = document.createRange();
  return Array.from(text.textContent!.matchAll(/\w+/g)).map(word => {
    range.setStart(text, word.index!);
    range.setEnd(text, word.index! + word[0].length);
    const rects = Array.from(range.getClientRects());
    return {
      word: word[0], parts: rects.length,
      clear: rects.length > 0 && rects.every(r =>
        [r.left + 1, r.right - 1].every(x => [r.top + 1, r.bottom - 1].every(y =>
          el.contains(document.elementFromPoint(x, y))))),
    };
  });
}

test.describe("Active market while reading notices", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 720 } });
  for (const theme of ["light", "dark"]) {
    test(`read a listed pair and exit Find a market at quadruple text in ${theme}`, async ({ page }) => {
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/trading/local:8-local:7?view=simple&marketNotice=1&pairs=hyphenated");
      const main = page.getByRole("main");
      const advanced = main.getByRole("button", { name: TERMS.advanced, exact: true });
      await advanced.click();
      const draft = main.getByRole("group", { name: TERMINAL.buyForm, exact: true })
        .getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      await draft.fill("0.80");
      const market = main.getByRole("combobox", { name: MARKET_SWITCH.label });
      const find = main.getByRole("button", { name: MARKET_SWITCH.find });
      const panel = main.getByRole("group", { name: MARKET_SWITCH.find });
      const search = panel.getByRole("searchbox");
      await page.evaluate(async () => {
        document.documentElement.style.setProperty("font-size", "400%", "important");
        await document.fonts.ready;
      });
      for (const width of [768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 720 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(page.getByText(CHART_COPY.unsupported, { exact: true }).first()).toBeVisible();
        await expect(market.locator("option:checked")).toHaveText("Unit-A/VQ");
        const fits = await market.evaluate(el => {
          const ctx = document.createElement("canvas").getContext("2d")!;
          ctx.font = getComputedStyle(el).font;
          return ctx.measureText(el.querySelector("option:checked")!.textContent!).width + 16 <= el.clientWidth;
        });
        expect.soft(fits, "full pair before the selector arrow at " + width).toBe(true);
        await market.focus();
        await page.keyboard.press("Tab");
        await expect(find).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(search).toBeFocused();
        await expect(panel.getByRole("button", { name: "Unit-A/VQ", exact: true })).toBeVisible();
        for (const item of [panel, search, ...await panel.getByRole("button").all()]) {
          const rect = (await item.boundingBox())!;
          expect.soft(rect.x).toBeGreaterThanOrEqual(0);
          expect.soft(rect.x + rect.width, "finder fits at " + width).toBeLessThanOrEqual(width);
        }
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.keyboard.press("Escape");
        await expect(panel).toBeHidden();
        await expect(find).toBeFocused();
        await expect(market).toHaveValue("local:8-local:7");
        await expect(advanced).toHaveAttribute("aria-pressed", "true");
        await expect(draft).toHaveValue("0.80");
      }
      // A native selector cannot wrap on short phones. Check that the full
      // current name is also readable without opening it or leaving the draft.
      for (const width of [320, 375]) {
        await page.setViewportSize({ width, height: 720 });
        // Let the desktop notice resize to its phone height before scrolling.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const title = main.getByRole("heading", { name: MARKET_SWITCH.heading("Unit-A/VQ"), level: 1 });
        await title.evaluate(el => el.scrollIntoView({ block: "start" }));
        await page.locator('[data-sonner-toast][data-front="true"]').hover();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const parts = await title.evaluate(renderedWords);
        expect.soft(parts.filter(word => !word.clear), "read the full pair at " + width).toEqual([]);
        expect.soft(await title.evaluate(el => el.clientHeight)).toBeGreaterThanOrEqual(44);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await expect(market).toHaveValue("local:8-local:7");
        await expect(draft).toHaveValue("0.80");
      }
    });
  }
  for (const [width, height] of [[1280, 720], [768, 720], [375, 720], [320, 640]]) for (const theme of ["light", "dark"]) {
    test(`the pair stays identifiable at the top of Advanced in ${theme} at ${width}px`, async ({ page }) => {
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      const main = page.getByRole("main");
      const advanced = main.getByRole("button", { name: TERMS.advanced, exact: true });
      await advanced.click();
      const price = (name: string) => main.getByRole("group", { name, exact: true })
        .getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const sell = price(TERMINAL.sellForm);
      const buy = price(TERMINAL.buyForm);
      await sell.fill("1.25");
      await buy.fill("0.80");
      await page.evaluate(() => document.fonts.ready);
      const market = main.getByRole("combobox", { name: MARKET_SWITCH.label });
      const note = main.getByRole("status").filter({ hasText: MARKET_SWITCH.none });
      const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
      const cards = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = cards.first().getByRole("button", { name: "Close toast" });
      await expect(cards).toHaveCount(1);
      await page.setViewportSize({ width, height });
      for (const count of [1, 2]) {
        if (count === 2) {
          for (let tick = 0; tick < 12 && await cards.count() === 1; tick++) await page.clock.runFor(1000);
          await expect(cards.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
        }
        for (const size of [100, 200, 400]) {
          await page.evaluate(value => {
            document.documentElement.style.setProperty("font-size", value + "%", "important");
            window.scrollTo(0, 0);
          }, size);
          await close.hover();
          await expect(cards).toHaveCount(count);
          if (count === 2) await expect(cards.last()).toHaveAttribute("data-expanded", "true");
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          expect(await page.evaluate(() => scrollY)).toBe(0);
          await expect(warning).toBeInViewport();
          await expect(market).toHaveValue("native-local:7");
          await expect(market.locator("option:checked")).toHaveText("Unit/VQ");
          const context = width + "px at " + size + "% with " + count + " message(s)";
          // Small screens may need a page scroll. Check the top first.
          const covered = await market.evaluate(el => {
            const title = el.closest("main")!.querySelector("h1")!.getBoundingClientRect();
            const row = el.parentElement!.parentElement!;
            const box = row.getBoundingClientRect();
            return Array.from(document.querySelectorAll('[data-sonner-toast][data-visible="true"][data-removed="false"]'))
              .some(card => {
                const r = card.getBoundingClientRect();
                if (title.height > 1 && title.top < r.bottom && title.bottom > r.top) return true;
                return box.top < r.bottom && box.bottom > r.top && box.left < r.right && box.right > r.left;
              });
          });
          expect.soft(covered, "market under messages at " + context).toBe(false);
          if (width === 1280) {
            const visible = await market.evaluate(el => {
              const r = el.getBoundingClientRect();
              return [r.left + 2, r.left + r.width / 2, r.right - 2].every(x =>
                el.contains(document.elementFromPoint(x, r.top + r.height / 2)));
            });
            expect.soft(visible, "active market covered at " + context).toBe(true);
            const words = await note.evaluate(renderedWords);
            expect.soft(words.filter(word => !word.clear), "market guidance covered at " + context).toEqual([]);
          }
          await market.focus();
          await page.keyboard.press("Tab");
          await expect(main.getByRole("button", { name: MARKET_SWITCH.find })).toBeFocused();
          await page.keyboard.press("Shift+Tab");
          await expect(market).toBeFocused();
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          expect.soft(await market.evaluate(el => {
            const r = el.getBoundingClientRect();
            return [r.left + 2, r.right - 2].every(x => [r.top + 2, r.bottom - 2].every(y =>
              el.contains(document.elementFromPoint(x, y))));
          }), "selector focus hidden at " + context).toBe(true);
          if (width < 768) await note.evaluate(el => el.scrollIntoView({ block: "start" }));
          await close.hover();
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          const guidance = await note.evaluate(renderedWords);
          expect.soft(guidance.filter(word => !word.clear), "guidance hidden at " + context).toEqual([]);
          await expect(market.locator("option")).toHaveCount(1);
          await expect(market).toHaveValue("native-local:7");
          await expect(advanced).toHaveAttribute("aria-pressed", "true");
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      }
      await close.click();
      await close.press("Enter");
      await expect(cards).toHaveCount(0);
      await expect(market).toHaveValue("native-local:7");
      await page.setViewportSize({ width: 1280, height: 720 });
      await expect(buy).toHaveValue("0.80");
      await expect(sell).toHaveValue("1.25");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

test.describe("Market messages before scrolling", () => {
  test.use({ reducedMotion: "reduce" });
  for (const [width, height] of [[320, 640], [1280, 720]]) for (const theme of ["light", "dark"]) {
    test(`identify the list and history in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      await price.fill("0.80");
      await page.evaluate(() => document.fonts.ready);
      const cards = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const chart = cards.filter({ hasText: CHART_COPY.unsupported });
      const list = cards.filter({ hasText: MARKET_SWITCH.failed });
      const close = cards.first().getByRole("button", { name: "Close toast" });
      await expect(chart).toBeVisible();
      for (const state of ["chart", "both", "list"]) {
        if (state === "both") {
          for (let tick = 0; tick < 12 && await cards.count() === 1; tick++) await page.clock.runFor(1000);
          await expect(list).toContainText(MARKET_SWITCH.retryHint);
        }
        if (state === "list") {
          await chart.getByRole("button").click();
          await expect(chart).toHaveCount(0);
        }
        await expect(cards).toHaveCount(state === "both" ? 2 : 1);
        for (const size of [100, 200, 400]) {
          await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
          await close.hover();
          if (state === "both") await expect(cards.last()).toHaveAttribute("data-expanded", "true");
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          for (const [card, topic] of [[chart, /\b(price|chart|history)\b/i], [list, /\b(markets?|list)\b/i]] as const) {
            if ((card === chart && state === "list") || (card === list && state === "chart")) continue;
            expect(await card.locator("[data-content]").evaluate(el => el.scrollTop)).toBe(0);
            const rendered = await card.locator("[data-title]").evaluate(renderedWords);
            const words = rendered.filter(part => part.clear).map(part => part.word).join(" ");
            expect.soft(words, state + " at " + size + "% before scrolling").toMatch(topic);
          }
        }
      }
      await close.press("Enter");
      await expect(cards).toHaveCount(0);
      await expect(price).toHaveValue("0.80");
      await expect(page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

test.describe("Unlisted price history beside a market list failure", () => {
  test.use({ reducedMotion: "reduce" });
  for (const [width, height] of [[320, 640], [1280, 720]]) for (const theme of ["light", "dark"]) {
    for (const hyphenated of [false, true])
    test(`identify the list and history in ${theme} at ${width}px${hyphenated ? " with a hyphenated ticker" : ""}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      let requests = 0;
      await page.route("**/datafeed/gateway/history?**", route => {
        requests++;
        return route.fulfill({ status: 404, json: { errmsg: "symbol not found" } });
      });
      await page.goto(hyphenated
        ? "/trading/local:8-local:7?view=simple&chartFeed=1&pairs=hyphenated"
        : "/trading/UnitVQ?view=simple&chartFeed=1");
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      await price.fill("0.80");
      await page.evaluate(() => document.fonts.ready);
      const cards = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const chart = main.getByRole("status").filter({ hasText: CHART_COPY.unsupported });
      const list = cards.filter({ hasText: MARKET_SWITCH.failed });
      const close = cards.first().getByRole("button", { name: "Close toast" });
      await expect(chart).toBeVisible();
      for (let tick = 0; tick < 12 && await cards.count() === 0; tick++) await page.clock.runFor(1000);
      if (hyphenated) expect(requests).toBe(0);
      else expect(requests).toBeGreaterThan(0);
      await expect(cards).toHaveCount(1);
      await expect(list).toContainText(MARKET_SWITCH.retryHint);
      for (const size of [100, 200, 400]) {
        await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
        await page.evaluate(() => window.scrollTo(0, 0));
        if (width === 320 || size === 400) {
          // On one column, scroll to the chart. Leave room for the notice above the first line.
          await chart.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - (innerWidth === 320 ? 168 : 420)));
        }
        await close.hover();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const lines = await chart.evaluate(renderedWords);
        expect(lines.length).toBeGreaterThan(1);
        expect.soft(lines.filter(line => line.parts !== 1), "keep words together at " + size + "%").toEqual([]);
        const first = size === 400 ? lines.slice(0, 2) : lines;
        expect.soft(first.filter(line => !line.clear), "chart behind the list failure at " + size + "%").toEqual([]);
        await expect(close).toBeInViewport({ ratio: 1 });
        const content = list.locator("[data-content]");
        if (width === 1280 && size === 400) {
          // Do not show the top half of a third line at the end of the title.
          const count = await content.evaluate(el =>
            el.clientHeight / parseFloat(getComputedStyle(el.querySelector("[data-title]")!).lineHeight));
          expect.soft(count).toBeGreaterThanOrEqual(1.99);
          expect.soft(count).toBeCloseTo(Math.round(count), 1);
        }
        if (await content.evaluate(el => el.scrollHeight > el.clientHeight)) {
          await close.focus();
          await page.keyboard.press("Tab");
          await expect(content).toBeFocused();
          await page.keyboard.press("End");
          await expect.poll(() => content.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
          await page.keyboard.press("Home");
          await expect.poll(() => content.evaluate(el => el.scrollTop)).toBe(0);
        }
      }
      await close.press("Enter");
      await expect(cards).toHaveCount(0);
      await expect(price).toHaveValue("0.80");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

async function checkNoticeClose(button: ReturnType<Page["locator"]>, scale: number) {
  await expect(button).toHaveAccessibleName("Close toast");
  // Measure the drawn cross. Its SVG has empty space around the lines.
  const icon = await button.locator("svg").evaluate(el => {
    const svg = el as SVGSVGElement;
    const bounds = svg.getBBox();
    const matrix = svg.getScreenCTM()!;
    const line = getComputedStyle(svg.querySelector("line")!);
    return {
      span: Math.min(bounds.width * matrix.a, bounds.height * matrix.d),
      weight: parseFloat(line.strokeWidth) * matrix.a,
      ink: line.stroke,
      fill: getComputedStyle(svg.closest("button")!).backgroundColor,
    };
  });
  expect.soft(icon.span, "visible Close cross at " + scale + "x").toBeGreaterThanOrEqual(scale === 1 ? 12 : 16);
  expect.soft(icon.weight, "Close stroke in CSS pixels").toBeGreaterThanOrEqual(2);
  expect.soft(contrast(icon.ink, icon.fill), "Close contrast").toBeGreaterThanOrEqual(3);
}

for (const width of [320, 1280]) for (const theme of ["light", "dark"]) {
  test(`Advanced market messages scale the title and retry guidance in ${theme} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
    const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    await price.fill("0.80");
    await amount.fill("8");
    const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
    const close = stack.first().locator("[data-close-button]");
    const title = stack.getByText(CHART_COPY.unsupported, { exact: true });
    const failure = stack.getByText(MARKET_SWITCH.failed, { exact: true });
    const hint = stack.getByText(MARKET_SWITCH.retryHint, { exact: true });
    await expect(stack).toHaveCount(1);
    await expect(title).toBeVisible();
    const font = (target: typeof title) => target.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    const normal = await font(title);
    expect(normal).toBeGreaterThanOrEqual(12);
    await checkNoticeClose(close, 1);
    await close.hover();
    await checkNoticeClose(close, 1);
    for (let tick = 0; tick < 12 && await stack.count() === 1; tick++) await page.clock.runFor(1000);
    await expect(stack).toHaveCount(2);
    await close.hover();
    await expect(stack.last()).toHaveAttribute("data-expanded", "true");
    await expect(failure).toBeVisible();
    await expect(hint).toBeVisible();
    const sizes = [normal, await font(failure), await font(hint)];
    for (const scale of [2, 4, 1]) {
      await page.evaluate(async value => {
        document.documentElement.style.setProperty("font-size", value + "%", "important");
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      }, 100 * scale);
      for (const [index, item] of [title, failure, hint].entries()) {
        expect.soft(await font(item), item.toString() + " at " + scale + "x").toBeCloseTo(sizes[index] * scale, 1);
      }
      await close.hover();
      await expect(stack.last()).toHaveAttribute("data-expanded", "true");
      const bar = page.locator("nav.sticky");
      const bottom = (await bar.boundingBox())?.y ?? 720;
      const top = (await stack.first().boundingBox())!;
      const older = (await stack.last().boundingBox())!;
      expect.soft(older.y).toBeGreaterThanOrEqual(top.y + top.height);
      expect.soft(older.y + older.height).toBeLessThanOrEqual(bottom);
      for (const item of await stack.all()) {
        const box = (await item.boundingBox())!;
        const text = item.locator("[data-content]");
        const area = (await text.boundingBox())!;
        expect.soft(area.y).toBeGreaterThanOrEqual(box.y);
        expect.soft(area.y + area.height).toBeLessThanOrEqual(box.y + box.height);
        expect.soft(await text.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        // Keep both enlarged messages at their original reading width.
        if (scale > 1) expect.soft(area.width).toBeGreaterThanOrEqual(width === 320 ? 181 : 249);
        const button = item.locator("[data-close-button]");
        await checkNoticeClose(button, scale);
        expect.soft(await button.evaluate(el => {
          const r = el.getBoundingClientRect();
          return r.width >= 44 && r.height >= 44 && [r.top + 1, r.bottom - 1].every(y =>
            el.contains(document.elementFromPoint(r.left + 22, y)));
        })).toBe(true);
        const overflow = await text.evaluate(el => el.scrollHeight > el.clientHeight);
        if (scale === 1) expect.soft(overflow, "entire standard-size message fits").toBe(false);
        if (overflow) {
          // Overlay scrollbars can be hidden even for a scrollable area.
          expect.soft(await text.evaluate(el => getComputedStyle(el, "::-webkit-scrollbar").width),
            "show a persistent scroll track in Chromium").not.toBe("auto");
          await button.focus();
          await page.keyboard.press("Tab");
          await expect(text).toBeFocused({ timeout: 800 });
          expect.soft(await text.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe("none");
          await page.keyboard.press("End");
          await expect.poll(() => text.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
          await page.keyboard.press("Home");
          await expect.poll(() => text.evaluate(el => el.scrollTop)).toBe(0);
          expect.soft(await text.evaluate(el => getComputedStyle(el.closest("[data-sonner-toast]")!).touchAction)).toMatch(/pan-y|auto/);
        }
      }
    }
    // Keyboard users can reach an older notice without moving the mouse.
    await page.mouse.move(1, 1);
    await expect(stack.last()).toHaveAttribute("data-expanded", "false");
    const rear = stack.last().locator("[data-close-button]");
    await stack.last().focus();
    await page.keyboard.press("Tab");
    await expect(rear).toBeFocused();
    await checkNoticeClose(rear, 1);
    await expect(rear).toHaveCSS("outline-style", "solid");
    await expect(rear).toHaveCSS("outline-width", "2px");
    const [ring, surface] = await rear.evaluate(el => [
      getComputedStyle(el).outlineColor, getComputedStyle(el.closest("[data-sonner-toast]")!).backgroundColor,
    ]);
    expect.soft(contrast(ring, surface), "Close focus contrast").toBeGreaterThanOrEqual(3);
    expect.soft(await rear.evaluate(el => {
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).opacity === "1" && el.contains(document.elementFromPoint(r.left + 22, r.top + 22));
    }), "older Close visible on Tab").toBe(true);

    // Cross the phone breakpoint without remounting the notifications.
    await page.keyboard.press("Alt+t");
    await page.setViewportSize({ width: width === 320 ? 1280 : 320, height: 640 });
    await expect(stack.last()).toHaveAttribute("data-expanded", "true");
    await expect.poll(async () => {
      const first = (await stack.first().boundingBox())!;
      const last = (await stack.last().boundingBox())!;
      const bar = await page.locator("nav.sticky").boundingBox();
      return last.y >= first.y + first.height && last.y + last.height <= (bar?.y ?? 640);
    }).toBe(true);
    await page.setViewportSize({ width, height: 720 });
    await expect(page.locator('[data-notice-host] [aria-live="polite"]')).toHaveCount(1);
    await close.hover();
    const before = await close.boundingBox();
    await page.mouse.down();
    await page.evaluate(async () => {
      document.documentElement.style.setProperty("font-size", "200%", "important");
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
    expect.soft(await close.boundingBox()).toEqual(before);
    await page.mouse.up();
    await expect(stack).toHaveCount(1);
    await close.press("Enter");
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    await expect(price).toHaveValue("0.80");
    await expect(amount).toHaveValue("8");
    if (width === 320) {
      await expect(main.getByRole("button", { name: SIMPLE_TRADE.buy, exact: true })).toHaveAttribute("aria-pressed", "true");
    } else await expect(form.getByText(TERMINAL.active)).toBeVisible();
    await expect(page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

async function checkWalletBeforeFocus(page: Page) {
  const connect = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet });
  await expect(connect).not.toBeFocused();
  await page.evaluate(() => document.fonts.ready);
  await expect.soft.poll(() => connect.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = Array.from(range.getClientRects()).filter(r => r.width && r.height);
    return lines.length > 0 && lines.every(line =>
      [line.left + 1, line.left + line.width / 2, line.right - 1].every(x =>
        el.contains(document.elementFromPoint(x, line.top + line.height / 2))));
  }), { message: "the entire Connect wallet label is readable before focus", timeout: 800 }).toBe(true);
}

async function checkConnectionOpening(page: Page) {
  const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
  await expect(warning).toBeInViewport();
  const opening = await warning.evaluate((el, label) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const bounds = el.getBoundingClientRect();
    let readable = false;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const start = node.textContent!.indexOf(label);
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + label.length);
      const rects = Array.from(range.getClientRects());
      readable = rects.length > 0 && rects.every(r =>
        r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom &&
        el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
      break;
    }
    const cue = getComputedStyle(el, "::before");
    return {
      readable, overflow: el.scrollHeight > el.clientHeight,
      cue: cue.content.includes("↕") && parseFloat(cue.fontSize) >= 16 && cue.color !== "rgba(0, 0, 0, 0)" && cue.display !== "none" && cue.visibility === "visible",
    };
  }, SHELL.connectionLabels.unavailable);
  expect.soft(opening.readable, "show the complete connection problem before focus").toBe(true);
  expect.soft(opening.cue, "indicate more warning text only when it scrolls").toBe(opening.overflow);
}

test.describe("Connect wallet before focus during market notices", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const size of [100, 200, 400]) for (const theme of ["light", "dark"]) for (const stacked of [false, true]) {
    test(`${theme} at ${size}% with ${stacked ? "two notices" : "one notice"}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => {
        localStorage.setItem("nova-theme", value);
        Object.assign(window, { injectedWeb3: { talisman: { enable: async () => {
          document.documentElement.dataset.unexpectedWalletRequest = "true";
          throw new Error("Opening the chooser must not request accounts");
        } } } });
      }, theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await amount.fill("8");
      const messages = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const dismiss = messages.first().locator("[data-close-button]");
      await dismiss.hover();
      if (stacked) {
        for (let tick = 0; tick < 12 && await messages.count() === 1; tick++) await page.clock.runFor(1000);
        await expect(messages.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
      }
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const header = page.getByRole("banner");
      const connect = header.getByRole("button", { name: TERMS.connectWallet });
      const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
      const nav = page.locator("nav.sticky");
      for (const height of [568, 640]) {
        await page.setViewportSize({ width: 320, height });
        await page.evaluate(() => window.scrollTo(0, 0));
        await dismiss.hover();
        await expect(messages).toHaveCount(stacked ? 2 : 1);
        if (stacked) await expect(messages.last()).toHaveAttribute("data-expanded", "true");
        await checkWalletBeforeFocus(page);
        await checkConnectionOpening(page);
        expect.soft(await connect.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13 * size / 100);
        for (const target of [connect, header.getByRole("button", { name: SHELL.openMenu }), ...await messages.locator("[data-close-button]").all()]) {
          const clear = await target.evaluate(el => {
            const r = el.getBoundingClientRect();
            return r.width >= 44 && r.height >= 44 && el.scrollWidth <= el.clientWidth + 1 &&
              [r.top + 2, r.top + r.height / 2, r.bottom - 2].every(y =>
                el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
          });
          expect.soft(clear, target.toString() + " clear at " + height).toBe(true);
        }
        const end = (await messages.last().boundingBox())!;
        expect.soft(end.y + end.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
      }
      if (theme === "light") await connect.tap();
      else await connect.press("Enter");
      const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title, exact: true });
      await expect(dialog.locator('[data-extension="talisman"]')).toBeEnabled({ timeout: 1500 });
      if (theme === "light") await dialog.getByRole("button", { name: SHELL.close, exact: true }).tap();
      else await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(page.locator("html")).not.toHaveAttribute("data-unexpected-wallet-request", "true");
      await expect(connect).toBeFocused();
      await expect(connect).toBeInViewport({ ratio: 1 });
      await expect(amount).toHaveValue("8");
      for (const link of await nav.getByRole("link").all()) {
        await link.focus();
        await expect(link).toBeInViewport({ ratio: 1 });
      }
      // Hide system scrollbars and check the rest of the message using the
      // same warning that was visible before opening the wallet chooser.
      await page.addStyleTag({ content: "[role=alert] { scrollbar-width: none; }" });
      await page.evaluate(() => window.scrollTo(0, 0));
      await dismiss.hover();
      await expect(warning).toContainText(/Prices may be out of date.*Waiting trades may still go through.*History/i);
      await checkConnectionOpening(page);
      if (size === 400) {
        const box = (await warning.boundingBox())!;
        const x = box.x + box.width / 2;
        const y = box.y + box.height - 8;
        const touch = await page.context().newCDPSession(page);
        await warning.evaluate(el => el.addEventListener("scrollend", () => {
          el.setAttribute("data-warning-scrolled", "");
        }, { once: true }));
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (const d of [8, 16, 28, 44, 60])
          await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - d }] });
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await expect(warning).toHaveAttribute("data-warning-scrolled", "");
        expect(await warning.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        await touch.detach();
        await warning.press("End");
        await expect.poll(() => warning.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
        await warning.press("Home");
        await expect.poll(() => warning.evaluate(el => el.scrollTop)).toBe(0);
        await expect(warning).toBeFocused();
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await dismiss.hover();
      await expect(messages).toHaveCount(stacked ? 2 : 1);
      await checkConnectionOpening(page);
      if (size === 400) {
        await warning.press("End");
        await expect(warning).toBeFocused();
        await expect.poll(() => warning.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        // Simulate removal on recovery while the reader is in the warning.
        await warning.evaluate(el => el.setAttribute("hidden", ""));
        await expect(warning).toBeHidden();
        await page.keyboard.press("Tab");
        await expect.poll(() => header.evaluate(el => el.contains(document.activeElement))).toBe(true);
      }
      await expect(amount).toHaveValue("8");
      await expect(connect).toBeEnabled();
    });
  }
});

for (const width of [320, 375, 480, 600]) {
  test(`Enlarged wallet and navigation before and after a notice at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const close = page.locator('[data-sonner-toast][data-front="true"] [data-close-button]');
    await close.hover();
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    await page.evaluate(() => window.scrollTo(0, 0));
    await checkWalletBeforeFocus(page);
    const nav = page.locator("nav.sticky");
    await page.addStyleTag({ content: "nav { scrollbar-width: none; }" });
    const checkNavigation = async () => {
      await expect.soft(nav.getByRole("link", { name: TERMS.trade, exact: true })).toHaveAttribute("aria-current", "page", { timeout: 800 });
      const overflow = await nav.evaluate(el => el.scrollHeight > el.clientHeight + 1);
      const cue = page.locator("[data-nav-scroll-cue]");
      if (overflow) {
        await expect.soft(cue, "make additional destinations discoverable before focus").toBeInViewport({ ratio: 1, timeout: 800 });
        await expect.soft(cue, "identify the active page beside the scroll hint").toContainText(TERMS.trade, { timeout: 800 });
      } else {
        await expect.soft(cue).toBeHidden();
      }
    };
    await checkNavigation();
    await close.click();
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    await checkNavigation();
    // The four links regain their usual space after dismissal.
    const room = await nav.evaluate(el => Math.min(el.scrollHeight, innerHeight * 0.4));
    expect.soft((await nav.boundingBox())!.height).toBeGreaterThanOrEqual(room - 1);
    await nav.getByRole("link").last().press("Enter");
    await expect(page).toHaveURL(/\/wallet/);
  });
}

for (const change of ["arrival", "expiry"]) {
  test(`Enlarged navigation holds a pressed link through notice ${change}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.clock.install();
    const expiry = change === "expiry";
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=" + (expiry ? "1" : "0"));
    await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    await page.evaluate(() => window.scrollTo(0, 0));
    const notices = page.locator("[data-sonner-toast]");
    await expect(notices).toHaveCount(expiry ? 1 : 0);
    const home = page.locator("nav.sticky").getByRole("link").first();
    await home.hover();
    const before = (await home.boundingBox())!;
    await page.mouse.down();
    for (let tick = 0; tick < 20 && !!await notices.count() === expiry; tick++) await page.clock.runFor(500);
    await expect(notices).toHaveCount(expiry ? 0 : 1);
    await page.clock.runFor(100);
    expect.soft(await home.boundingBox(), "keep Home under the pointer").toEqual(before);
    expect.soft(await home.evaluate((el, r) =>
      el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)), before)).toBe(true);
    await page.mouse.up();
    await expect(page).toHaveURL(/\/$/, { timeout: 1200 });
  });
}

test("Connect wallet stays under the pointer when the last notice expires", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.clock.install();
  await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
  await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).click();
  await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await checkWalletBeforeFocus(page);
  const connect = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet });
  const notices = page.locator("[data-sonner-toast]");
  await expect(notices).toHaveCount(1);
  await connect.hover();
  const position = await connect.boundingBox();
  await page.mouse.down();
  for (let tick = 0; tick < 20 && await notices.count(); tick++) await page.clock.runFor(500);
  await expect(notices).toHaveCount(0);
  await page.clock.runFor(100);
  expect.soft(await connect.boundingBox()).toEqual(position);
  await page.mouse.up();
  await expect(page.getByRole("dialog", { name: CONNECT_WALLET.title, exact: true })).toBeVisible({ timeout: 1200 });
  await page.keyboard.press("Escape");
  await expect(connect).toBeFocused();
  await expect(connect).toBeInViewport({ ratio: 1 });
});

test.describe("Advanced market messages scale for touch", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce", viewport: { width: 320, height: 640 } });

  test("a reader can scroll an enlarged chart warning and still tap Close", async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).tap();
    const card = page.locator('[data-sonner-toast][data-front="true"]');
    const copy = card.locator("[data-content]");
    const close = card.locator("[data-close-button]");
    const cue = () => card.locator("[data-icon]").evaluate(el => getComputedStyle(el, "::after").content);
    await expect(copy).toHaveText(CHART_COPY.unsupported);
    expect(await cue()).toBe("none");
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(copy).toHaveAttribute("tabindex", "0");
    expect.soft(await cue(), "indicate more text even with hidden system scrollbars").not.toBe("none");
    const area = (await copy.boundingBox())!;
    const start = await close.boundingBox();
    const bar = (await page.locator("nav.sticky").boundingBox())!;
    const warning = page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable });
    const band = (await warning.boundingBox())!;
    expect.soft(area.y).toBeGreaterThanOrEqual(band.y + band.height);
    expect.soft(area.y + area.height).toBeLessThanOrEqual(bar.y);
    const line = await warning.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const first = range.getClientRects()[0];
      const bounds = el.getBoundingClientRect();
      return first.top >= bounds.top && first.bottom <= bounds.bottom && el.scrollWidth <= el.clientWidth;
    });
    expect.soft(line, "the connection warning starts with a readable line").toBe(true);
    await checkWalletBeforeFocus(page);
    await warning.focus();
    await page.keyboard.press("End");
    await expect.poll(() => warning.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
    await page.keyboard.press("Home");
    await expect.poll(() => warning.evaluate(el => el.scrollTop)).toBe(0);
    const session = await page.context().newCDPSession(page);
    // A tap while the text is still flinging can stop the fling instead
    // of activating Close. Observe the end of this gesture before the tap.
    await copy.evaluate(el => el.addEventListener("scrollend", () => {
      el.setAttribute("data-pan-complete", "");
    }, { once: true }));
    const x = area.x + area.width / 2;
    const y = area.y + area.height - 8;
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (const distance of [8, 16, 28, 44, 60, 80]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - distance }] });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => copy.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await expect(copy).toHaveAttribute("data-pan-complete", "");
    await expect(card).toHaveAttribute("data-removed", "false");
    expect(await close.boundingBox()).toEqual(start);
    const connect = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet });
    await connect.focus();
    await expect.soft.poll(() => connect.evaluate(el => {
      const box = el.getBoundingClientRect();
      return [box.top + 2, box.bottom - 2].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
    }), { timeout: 600 }).toBe(true);
    await expect(connect).toBeFocused();
    await close.tap();
    await expect(card).toHaveCount(0, { timeout: 1000 });
    await expect(warning).toBeVisible();
  });
});

test.describe("Advanced market messages scale through dismissal and recovery", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce", viewport: { width: 320, height: 640 } });

  test.beforeEach(async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).tap();
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(1);
  });

  test("a normal swipe dismisses a short message", async ({ page }) => {
    const card = page.locator("[data-sonner-toast]");
    const title = card.getByText(CHART_COPY.unsupported, { exact: true });
    const box = (await title.boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (const distance of [8, 16, 28, 44, 60, 80]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - distance }] });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(card).toHaveCount(0, { timeout: 1000 });
  });

  test("two enlarged messages leave the focused wallet action and navigation usable", async ({ page }) => {
    const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
    const close = stack.first().locator("[data-close-button]");
    await close.hover();
    for (let tick = 0; tick < 12 && await stack.count() === 1; tick++) await page.clock.runFor(1000);
    await expect(stack).toHaveCount(2);
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    await page.evaluate(() => window.scrollTo(0, 0));
    await close.hover();
    await expect(stack.last()).toHaveAttribute("data-expanded", "true");
    await checkWalletBeforeFocus(page);
    const connect = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet });
    await connect.focus();
    await close.hover();
    await expect(connect).toBeFocused();
    const bar = (await page.locator("nav.sticky").boundingBox())!;
    const action = (await connect.boundingBox())!;
    const last = (await stack.last().boundingBox())!;
    expect.soft((await stack.first().boundingBox())!.y).toBeGreaterThanOrEqual(action.y + action.height + 4);
    expect.soft(last.y + last.height).toBeLessThanOrEqual(bar.y);
    await close.click();
    await expect(stack).toHaveCount(1);
    await close.press("Enter");
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    await connect.tap();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  for (const width of [320, 1280]) for (const moves of [false, true])
  test(`a second market failure cannot replace Close under a pressed pointer at ${width}px${moves ? " with movement" : ""}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const messages = page.locator('[data-sonner-toast][data-removed="false"]');
    const chart = messages.filter({ hasText: CHART_COPY.unsupported });
    const close = chart.locator("[data-close-button]");
    await close.hover();
    const before = (await close.boundingBox())!;
    await page.mouse.down();
    if (moves) {
      // Sonner sets swipe direction on the first move, then translates the card.
      for (const drift of [2, 5]) {
        await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2 - drift);
      }
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect.soft(await close.boundingBox(), "Close stays still during a press").toEqual(before);
    }
    for (let tick = 0; tick < 12 && await messages.count() === 1; tick++) await page.clock.runFor(1000);
    await expect(messages).toHaveCount(2);
    expect.soft(await close.boundingBox()).toEqual(before);
    expect.soft(await close.evaluate(el => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.left + 22, box.top + 22));
    }), "the pressed Close remains on top").toBe(true);
    await page.mouse.up();
    await expect(chart).toHaveCount(0, { timeout: 1000 });
    await expect(messages).toHaveCount(1);
    await expect(messages).toContainText(MARKET_SWITCH.retryHint);
  });
});

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    for (const size of [100, 200, 400]) {
      test(`Markets keeps short headings and guide totals together in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.goto("/markets");
        await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
        const main = page.getByRole("main");
        const heading = main.getByRole("heading", { level: 1, name: TERMS.markets, exact: true });
        const progress = main.getByText(TOUR.step(1, 3), { exact: true });
        const close = main.getByRole("button", { name: TOUR.close, exact: true });
        const show = main.getByRole("button", { name: TOUR.show, exact: true });
        const connect = main.getByRole("button", { name: TERMS.connectWallet, exact: true });
        await expect(progress).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        // Read rendered line breaks even when the text spans several elements.
        const lines = (target: typeof heading) => target.evaluate(el => {
          const rows = new Map<number, string>();
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent ?? "";
            for (let i = 0; i < text.length; i++) {
              if (/\s/.test(text[i])) continue;
              range.setStart(node, i);
              range.setEnd(node, i + 1);
              const y = Math.round(range.getBoundingClientRect().top);
              rows.set(y, (rows.get(y) ?? "") + text[i]);
            }
          }
          return Array.from(rows.values());
        });
        const checkGuide = async () => {
          await expect(progress).toBeVisible();
          await connect.focus();
          await page.keyboard.press("Shift+Tab");
          await expect(close).toBeFocused();
          const clear = await close.evaluate(async el => {
            await new Promise(requestAnimationFrame);
            const box = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
            const header = document.querySelector("header")!;
            const top = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
            return style.outlineStyle === "solid" && ring >= 4 && box.left >= ring && box.right + ring <= innerWidth &&
              box.top - ring >= top && box.bottom + ring <= innerHeight &&
              [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
          });
          expect.soft(clear, "Close has a clear keyboard focus outline").toBe(true);
          const guidance = main.getByText(TOUR.beforeSetup, { exact: true });
          await expect(guidance).toBeVisible();
          const instruction = await lines(guidance);
          expect.soft(instruction.join("")).toBe(TOUR.beforeSetup.replace(/\s/g, ""));
          if (width === 1280) {
            const lastPhrase = TOUR.beforeSetup.split(" ").slice(-3).join("");
            expect.soft(instruction.at(-1), "the final phrase stays together on desktop").toContain(lastPhrase);
          } else if (width > 320 || size < 400) {
            // At 320px with quadruple text the last two words exceed the available width.
            const lastPair = TOUR.beforeSetup.split(" ").slice(-2).join("");
            expect.soft(instruction.at(-1), "avoid a lone last word where the pair fits").toContain(lastPair);
          }
          expect.soft(await guidance.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
            el.scrollHeight <= el.clientHeight + 1 && el.getBoundingClientRect().left >= 0 &&
            el.getBoundingClientRect().right <= innerWidth)).toBe(true);
          expect.soft(await guidance.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14 * size / 100);
          const rows = await lines(progress);
          expect.soft(rows.at(-1), "total stays with its context").toMatch(/of3$/);
          const bounds = (await close.boundingBox())!;
          expect.soft(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
        };
        await checkGuide();
        await close.press("Enter");
        await expect(progress).toHaveCount(0);
        await expect(connect).toBeFocused();
        await expect(heading).toBeVisible();
        const title = await lines(heading);
        expect.soft(title, "Markets fits on one line at the tested sizes").toEqual([TERMS.markets]);
        expect.soft(await heading.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
            el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
        expect.soft(title, "no isolated letter in Markets").not.toContainEqual(expect.stringMatching(/^.$/));
        expect.soft(await heading.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(20 * size / 100);
        await show.press("Enter");
        await expect(connect).toBeFocused();
        await checkGuide();
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await connect.press("Enter");
        await expect(page.getByRole("dialog")).toHaveCount(1);
        await expect(page.getByRole("dialog", { name: CONNECT_WALLET.title })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(connect).toBeFocused();
      });
    }
  }
}

for (const theme of ["light", "dark"]) {
  test(`Markets wallet chooser keeps the title words together at 320px and 400% in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/markets");
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    const opener = page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet, exact: true });
    await opener.press("Enter");
    const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title, exact: true });
    const close = dialog.getByRole("button", { name: SHELL.close, exact: true });
    await expect(dialog.getByRole("heading", { name: CONNECT_WALLET.getWallet })).toBeVisible();
    await expect(close).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const view = await dialog.evaluate(el => {
      const title = document.getElementById(el.getAttribute("aria-labelledby")!)!;
      const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const lines = new Map<number, string>();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? "";
        for (let i = 0; i < text.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const y = Math.round(range.getBoundingClientRect().top);
          lines.set(y, (lines.get(y) ?? "") + text[i]);
        }
      }
      const box = title.getBoundingClientRect();
      return {
        words: Array.from(lines.values()).join(" ").trim().split(/\s+/),
        font: parseFloat(getComputedStyle(title).fontSize),
        fits: box.left >= 0 && box.right <= innerWidth && title.scrollWidth <= title.clientWidth + 1,
      };
    });
    expect.soft(view.words, "whole words in the visible chooser name").toEqual(CONNECT_WALLET.title.split(" "));
    expect.soft(view.font).toBeGreaterThanOrEqual(64);
    expect.soft(view.fits).toBe(true);
    const target = (await close.boundingBox())!;
    expect.soft(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [375, 100], [375, 200], [375, 400], [768, 400], [1280, 100], [1280, 200], [1280, 400]]) {
    test(`Markets wallet chooser keeps guidance and discovered wallets reachable in ${theme} at ${width}px and ${text}%`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/markets");
      await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
      const opener = page.getByRole("main").getByRole("button", { name: TERMS.connectWallet, exact: true });
      await opener.press("Enter");
      const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title, exact: true });
      const close = dialog.getByRole("button", { name: SHELL.close, exact: true });
      const retry = dialog.getByRole("button", { name: CONNECT_WALLET.recheck, exact: true });
      await expect(retry).toBeVisible();
      await dialog.evaluate(async el => {
        await document.fonts.ready;
        await Promise.all(el.getAnimations().map(a => a.finished));
      });
      const inspect = async () => {
        await expect(dialog).toHaveAccessibleName(CONNECT_WALLET.title);
        const layout = await close.evaluate(el => {
          const panel = el.closest('[role="dialog"]')!;
          const title = document.getElementById(panel.getAttribute("aria-labelledby")!)!;
          const box = title.getBoundingClientRect();
          const target = el.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(title);
          const rows = new Set(Array.from(range.getClientRects()).filter(r => r.width).map(r => Math.round(r.top)));
          return {
            font: parseFloat(getComputedStyle(title).fontSize),
            lines: rows.size,
            separate: box.right <= target.left || box.top >= target.bottom,
            target: Math.min(target.width, target.height),
            fits: title.scrollWidth <= title.clientWidth + 1 && panel.scrollWidth <= panel.clientWidth + 1 &&
              panel.parentElement!.scrollWidth <= panel.parentElement!.clientWidth + 1,
          };
        });
        expect.soft(layout.font).toBeGreaterThanOrEqual(16 * text / 100);
        expect.soft(layout.lines, "at most one line per word").toBeLessThanOrEqual(2);
        expect.soft(layout.separate && layout.fits, "title, Close and panel").toBe(true);
        expect.soft(layout.target).toBeGreaterThanOrEqual(44);
        const items = dialog.locator("a[href], button");
        for (const item of await items.all()) {
          const result = await item.evaluate(el => {
            el.scrollIntoView({ block: "center", behavior: "instant" });
            const r = el.getBoundingClientRect();
            return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
              el.scrollWidth <= el.clientWidth + 1 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
          });
          expect.soft(result, (await item.innerText()).slice(0, 40)).toBe(true);
        }
      };
      await inspect();
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await retry.press("Enter");
      await expect(dialog.getByText(CONNECT_WALLET.notFound)).toBeVisible();
      await retry.evaluate(el => el.addEventListener("click", () => {
        Object.assign(window, { injectedWeb3: { talisman: { enable: async () => {
          document.documentElement.dataset.unexpectedWalletRequest = "true";
          throw new Error("Reading the chooser must not request accounts");
        } } } });
      }, { once: true, capture: true }));
      await retry.press("Enter");
      const found = dialog.locator('[data-extension="talisman"]');
      await expect(found).toBeEnabled();
      await expect(found).toBeFocused();
      await expect(found).toHaveAccessibleDescription(CONNECT_WALLET.detected);
      await expect(found).toHaveAccessibleName("Talisman");
      const title = found.getByText("Talisman", { exact: true });
      await expect(title).toBeVisible();
      const name = await title.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = Array.from(range.getClientRects()).filter(r => r.width);
        const button = el.closest("button")!.getBoundingClientRect();
        const panel = el.closest('[role="dialog"]')!;
        return {
          rows: new Set(lines.map(r => Math.round(r.top))).size,
          font: parseFloat(getComputedStyle(el).fontSize),
          fits: lines.every(r => r.left >= button.left && r.right <= button.right &&
            r.top >= button.top && r.bottom <= button.bottom) &&
            el.scrollWidth <= el.clientWidth + 1 && panel.scrollWidth <= panel.clientWidth + 1,
        };
      });
      expect.soft(name.rows, "the detected wallet name stays whole").toBe(1);
      expect.soft(name.font).toBeGreaterThanOrEqual(14 * text / 100);
      expect.soft(name.fits).toBe(true);
      await inspect();
      await expect(page.locator("html")).not.toHaveAttribute("data-unexpected-wallet-request", "true");
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }
}

async function waitingPromptAtRetry(page: Page, theme: string, expand: boolean) {
  await page.setViewportSize({ width: 768, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
  await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const notice = page.locator('[data-sonner-toast][data-front="true"][data-removed="false"]').first();
  const close = notice.locator("[data-close-button]");
  await expect(close).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const prompt = main.getByText(LIST_STATE.disconnected, { exact: true });
  await expect(prompt).toBeVisible();
  await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).press("Enter");
  const form = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
  const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
  const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
  await price.fill("3.00");
  await amount.fill("8");
  const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
  await grouping.selectOption("100");
  await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
  await grouping.press("Tab");
  const retry = main.getByRole("button", { name: SHELL.tryAgain, exact: true });
  await expect(retry).toBeFocused();

  const covered = () => prompt.evaluate(async el => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const range = document.createRange();
    range.selectNodeContents(el);
    return Array.from(range.getClientRects()).flatMap(rect => {
      const y = rect.top + rect.height / 2;
      return [rect.left + 1, rect.left + rect.width / 2, rect.right - 1].flatMap(x => {
        const hit = document.elementFromPoint(x, y);
        return el.contains(hit) ? [] : [[x, y, hit?.closest("[data-sonner-toast]") ? "notice" : hit?.tagName]];
      });
    });
  });
  const inset = await prompt.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect().left - el.getBoundingClientRect().left;
  });
  expect.soft(inset, "leave space between the wallet prompt and its card border").toBeGreaterThanOrEqual(8);
  if (expand) {
    await close.hover();
    const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
    await expect(stack.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible({ timeout: 15000 });
    await expect(stack).toHaveCount(2);
    await close.hover();
    await expect(stack.first()).toHaveAttribute("data-expanded", "true");
    expect.soft(await covered(), "read the prompt beside two messages").toEqual([]);
    const before = (await close.boundingBox())!;
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    const held = (await close.boundingBox())!;
    expect(held.x).toBeCloseTo(before.x, 0);
    expect(held.y).toBeCloseTo(before.y, 0);
    await page.mouse.up();
    await expect(stack).toHaveCount(1);
    expect.soft(await covered(), "read the prompt after one dismissal").toEqual([]);
  } else {
    await expect(close).toBeVisible();
    expect.soft(await covered(), "read the full wallet prompt during the notice").toEqual([]);
    await expect(retry).toBeFocused();
  }
  await close.click();
  await expect(notice).toHaveCount(0);
  expect.soft(await covered(), "read the full wallet prompt during dismissal").toEqual([]);
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await expect(prompt).toHaveCSS("margin-right", "0px");
  expect.soft(await covered(), "read the full wallet prompt after dismissal").toEqual([]);
  await grouping.selectOption("1");
  await expect(main.getByText(TERMINAL.deepError)).toHaveCount(0);
  await expect(prompt).toBeVisible();
  await expect(main.getByText(HISTORY.noWaiting)).toHaveCount(0);
  await expect(price).toHaveValue("3.00");
  await expect(amount).toHaveValue("8");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

for (const theme of ["light", "dark"]) {
  test(`Advanced Waiting trades prompt stays readable beside the book retry at 768px in ${theme}`, async ({ page }) => {
    await waitingPromptAtRetry(page, theme, false);
  });
}

test("Advanced Waiting trades prompt beside two notices at 768px in light", async ({ page }) => {
  await waitingPromptAtRetry(page, "light", true);
});

for (const theme of ["light", "dark"]) {
  for (const [width, size] of [[320, 100], [320, 200], [601, 400], [767, 200], [768, 100], [768, 400], [769, 200], [1280, 100], [1280, 200]]) {
    test(`Advanced Waiting trades prompt when scrolling in ${theme} at ${width}px and ${size}%`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const prompt = main.getByText(LIST_STATE.disconnected, { exact: true });
      const notice = page.locator('[data-sonner-toast][data-front="true"][data-removed="false"]').first();
      const close = notice.locator("[data-close-button]");
      await expect(close).toBeVisible();
      await expect(prompt).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // Read the prompt just below the header, where notices normally appear.
      const hidden = await prompt.evaluate(async el => {
        const header = document.querySelector("header")!;
        const top = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
        const range = document.createRange();
        range.selectNodeContents(el);
        window.scrollBy(0, range.getBoundingClientRect().top - top - 24);
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        return Array.from(range.getClientRects()).filter(r =>
          [r.left + 1, r.left + r.width / 2, r.right - 1].some(x =>
            !el.contains(document.elementFromPoint(x, r.top + r.height / 2)))).length;
      });
      await expect(close).toBeVisible();
      expect.soft(hidden, "all lines of the wallet prompt are readable").toBe(0);
      const split = await prompt.evaluate(el => {
        const range = document.createRange();
        return Array.from(el.textContent!.matchAll(/\S+/g)).filter(word => {
          range.setStart(el.firstChild!, word.index!);
          range.setEnd(el.firstChild!, word.index! + word[0].length);
          return range.getClientRects().length > 1;
        }).map(word => word[0]);
      });
      expect.soft(split).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await close.click();
      await expect(notice).toHaveCount(0);
      await expect(prompt).toBeVisible();
      await expect(main.getByText(HISTORY.noWaiting)).toHaveCount(0);
      await expect(main.getByRole("button", { name: TERMINAL.waitingTrades })).toHaveAttribute("aria-pressed", "true");
    });
  }
}

for (const [width, height, theme] of [
  [320, 640, "light"], [320, 640, "dark"], [320, 568, "dark"],
  [320, 600, "light"], [1280, 720, "light"], [1280, 720, "dark"],
] as const) {
  test(`Advanced book captions during notices at ${width} by ${height} with double text in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    if (height !== 640) await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
    await grouping.selectOption("100");
    await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
    await grouping.press("Tab");
    const retry = main.getByRole("button", { name: SHELL.tryAgain, exact: true });
    const captions = main.locator("[data-book-heading] + div");
    const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
    const close = stack.first().locator("[data-close-button]");
    const checkText = async (stage: string) => {
      await expect(retry).toBeFocused();
      await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      for (const control of [grouping, retry]) {
        const clear = await control.evaluate(el => {
          const r = el.getBoundingClientRect();
          return [r.top + 1, r.bottom - 1].every(y =>
            el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        });
        expect.soft(clear, stage + " keeps " + control.toString() + " reachable").toBe(true);
      }
      for (const label of [HISTORY.tradePrice, TERMINAL.size, TERMINAL.deepError, TERMINAL.deepHint]) {
        const scope = label === HISTORY.tradePrice || label === TERMINAL.size ? captions : main;
        const covered = await scope.getByText(label, { exact: true }).evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Array.from(range.getClientRects()).flatMap((line, i) => {
            const y = line.top + line.height / 2;
            for (const x of [line.left + 1, line.left + line.width / 2, line.right - 1]) {
              const hit = document.elementFromPoint(x, y);
              if (!el.contains(hit)) return [{ line: i + 1, y, by: hit?.closest("[data-sonner-toast]") ? "notice" : hit?.tagName }];
            }
            return [];
          });
        });
        expect.soft(covered, stage + " covers " + label).toEqual([]);
      }
    };
    await checkText("Keyboard arrival");
    await close.hover();
    // Keep the real retry delay on the original short phone.
    if (height !== 640) {
      for (let tick = 0; tick < 12 && await stack.count() === 1; tick++) await page.clock.runFor(1000);
    }
    await expect(stack.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible({ timeout: 15000 });
    await expect(stack).toHaveCount(2);
    await page.mouse.move(1, 1);
    await expect(stack.first()).toHaveAttribute("data-expanded", "false");
    await checkText("Collapsed stack");
    await close.hover();
    await expect(stack.last()).toHaveAttribute("data-expanded", "true");
    await checkText("Expanded stack");
    await expect(stack.locator("[data-close-button]")).toHaveCount(2);
    if (width === 1280) {
      const title = main.getByText(ADVANCED_TERMS.book, { exact: true });
      const banner = (await page.getByRole("banner").boundingBox())!;
      expect.soft((await title.boundingBox())!.y, "the book title clears the sticky header")
        .toBeGreaterThanOrEqual(banner.y + banner.height);
    }
    for (const item of await stack.all()) {
      const content = item.locator("[data-content]");
      const lines = await content.evaluate(el =>
        el.clientHeight / parseFloat(getComputedStyle(el.querySelector("[data-title]")!).lineHeight));
      expect.soft(lines, "leave complete lines beside Close").toBeGreaterThanOrEqual(height === 568 ? 1 : 2);
      if (await content.evaluate(el => el.scrollHeight > el.clientHeight)) {
        const cueSpace = await item.evaluate(el => {
          const icon = el.querySelector("[data-icon]")!;
          const cue = getComputedStyle(icon, "::after");
          return el.getBoundingClientRect().bottom - icon.getBoundingClientRect().bottom - parseFloat(cue.lineHeight);
        });
        expect.soft(cueSpace, "the scroll cue fits inside the card").toBeGreaterThanOrEqual(0);
        await item.locator("[data-close-button]").focus();
        await page.keyboard.press("Tab");
        await expect(content).toBeFocused();
        await page.keyboard.press("End");
        await expect.poll(() => content.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
      }
    }
    await close.hover();
    const held = await close.boundingBox();
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    expect(await close.boundingBox()).toEqual(held);
    await page.mouse.up();
    await expect(stack).toHaveCount(1);
    await close.press("Enter");
    await expect(stack).toHaveCount(0);
    await expect(grouping).toHaveValue("100");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

for (const [side, theme, width, size, count, height = 720] of [
  ["sell", "light", 320, 100, 2, 480],
  ["buy", "dark", 320, 200, 2], ["sell", "light", 320, 200, 2],
  ["sell", "dark", 320, 100, 2], ["buy", "light", 320, 200, 1],
  ["sell", "light", 1280, 100, 1], ["buy", "dark", 1280, 200, 2],
] as const) {
  test(`Advanced amount beside expiry for ${side} in ${theme} at ${width}px and ${size}% with ${count} ${count === 1 ? "message" : "messages"} at ${height}px high`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    const buy = side === "buy";
    if (!buy && width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
    const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
    const label = TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit");
    const caption = form.getByText(label, { exact: true });
    const amount = form.getByRole("textbox", { name: label });
    const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const expiry = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
    const post = form.getByRole("checkbox", { name: ORDER_OPTIONS.postOnly });
    const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
    const close = stack.first().locator("[data-close-button]");
    await price.fill("0.80");
    await post.check();
    await expiry.selectOption("1h");
    await close.hover();
    if (count === 2) {
      for (let tick = 0; tick < 12 && await stack.count() === 1; tick++) await page.clock.runFor(1000);
    }
    const checkSizing = async () => {
      const sizing = (await form.locator("[data-order-sizing]").boundingBox())!;
      for (const item of await stack.all()) {
        const card = (await item.boundingBox())!;
        expect.soft(card.x >= sizing.x + sizing.width || card.x + card.width <= sizing.x ||
          card.y + card.height <= sizing.y || card.y >= sizing.y + sizing.height,
        "amount feedback leaves the balance and sizing area clear").toBe(true);
      }
    };
    const exact = "0001234567890123456.123456789012345600";
    for (const raw of [exact, "8x", "8.00"]) {
      await amount.fill(raw);
      await amount.press("Shift+Tab");
      await expect(expiry).toBeFocused();
      await expect(expiry).toHaveAccessibleDescription(ORDER_OPTIONS.expiresHelp);
      await expect(amount).toHaveValue(raw);
      // Read down from Expires to the amount, leaving keyboard focus unchanged.
      await caption.evaluate(el => {
        const top = Math.max(72, document.querySelector("header")!.getBoundingClientRect().bottom + 12);
        window.scrollBy(0, el.getBoundingClientRect().top - top);
      });
      await close.hover();
      await expect(stack).toHaveCount(count);
      if (count === 2) await expect(stack.last()).toHaveAttribute("data-expanded", "true");
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      const detail = raw === exact ? form.getByText(exact + " Unit", { exact: true }) :
        raw === "8x" ? form.getByText(AMOUNT_INPUT.amount.format, { exact: true }) : null;
      if (detail) {
        await expect(amount).toHaveAccessibleDescription(raw === exact ?
          ORDER_OPTIONS.fullAmount + " " + exact + " Unit" : AMOUNT_INPUT.amount.format);
        await expect(detail).toBeVisible();
        const hidden = await detail.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Array.from(range.getClientRects()).filter(r => r.width > 0 &&
            ![r.left + 1, r.right - 1].every(x => el.contains(document.elementFromPoint(x, r.top + r.height / 2)))).length;
        });
        expect.soft(hidden, "every line of the full amount or correction stays readable").toBe(0);
        await checkSizing();
      }
      if (raw !== exact) await expect(form.getByText(ORDER_OPTIONS.fullAmount, { exact: true })).toHaveCount(0);
      if (raw === "8.00") {
        const balance = form.getByText(ORDER_OPTIONS.available, { exact: true }).locator("..");
        await expect(balance).toContainText(ORDER_OPTIONS.unknown);
        const choices = form.getByRole("group", { name: ORDER_OPTIONS.share }).getByRole("button");
        await expect(choices).toHaveCount(4);
        for (const item of [balance, ...await choices.all(), form.getByRole("slider", { name: ORDER_OPTIONS.share })]) {
          expect.soft(await item.evaluate(el => {
            const r = el.getBoundingClientRect();
            return [r.top + 1, r.bottom - 1].every(y =>
              el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
          }), item.toString() + " readable after correction").toBe(true);
        }
      }
      for (const target of [amount, caption, ...await stack.locator("[data-close-button]").all()]) {
        expect.soft(await target.evaluate(el => {
          const r = el.getBoundingClientRect();
          return [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        }), target.toString() + " remains uncovered").toBe(true);
      }
      await expect(expiry).toBeFocused();
      await expect(expiry).toHaveValue("1h");
      await expect(post).toBeChecked();
    }
    await expect(price).toHaveValue("0.80");
    await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
    await expect(form.getByRole("slider", { name: ORDER_OPTIONS.share })).toBeDisabled();
    // Dismiss the stack with the full value or its correction still present.
    const final = buy ? exact : "8x";
    if (count === 2) await expiry.selectOption("never");
    await amount.fill(final);
    await amount.press("Shift+Tab");
    const description = buy ? ORDER_OPTIONS.fullAmount + " " + exact + " Unit" : AMOUNT_INPUT.amount.format;
    await expect(amount).toHaveAccessibleDescription(description);
    const text = form.getByText(buy ? exact + " Unit" : AMOUNT_INPUT.amount.format, { exact: true });
    if (width === 320) {
      await caption.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 72));
      await close.hover();
      await expect.poll(() => text.evaluate(el => {
        const r = el.getBoundingClientRect();
        return [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + 1, y)));
      })).toBe(true);
    }
    await close.hover();
    await checkSizing();
    const pressed = await close.boundingBox();
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    expect(await close.boundingBox()).toEqual(pressed);
    await page.mouse.up();
    await expect(stack).toHaveCount(count - 1);
    if (count === 2) await close.press("Enter");
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    await expect(amount).toHaveValue(final);
    await expect(amount).toHaveAccessibleDescription(description);
    await expect(expiry).toHaveValue(count === 2 ? "never" : "1h");
    await expect.poll(() => text.evaluate(el => {
      const end = el.closest("p")!.getBoundingClientRect().bottom;
      return el.closest("fieldset")!.querySelector("[data-order-sizing]")!.getBoundingClientRect().top - end;
    })).toBeLessThanOrEqual(12 * size / 100 + 1);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test.describe("Advanced history during notices", () => {
  test.use({ reducedMotion: "reduce" });
  for (const width of [320, 768, 1280]) for (const size of [100, 200]) for (const theme of ["light", "dark"])
  for (const height of width === 1280 ? [800] : width === 320 && size === 200 ? [720, 640] : [720]) {
    test(`${width}px at ${size}% in ${theme} at ${height}px high`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await price.fill("0.80");
      await amount.fill("8");
      const group = main.getByRole("group", { name: HISTORY.lists });
      const names = [TERMINAL.waitingTrades, TERMINAL.orderHistory, TERMINAL.tradeHistory, TERMS.funds];
      const tabs = names.map(name => group.getByRole("button", { name, exact: true }));
      const notices = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = notices.first().locator("[data-close-button]");
      const review = async (selected: number, count: number) => {
        const status = main.getByText(selected === 3 ? FUNDS.connect : LIST_STATE.disconnected, { exact: true });
        await expect(status).toBeVisible();
        await group.evaluate(el => {
          const edge = Math.max(0, document.querySelector("header")!.getBoundingClientRect().bottom);
          window.scrollBy(0, el.getBoundingClientRect().top - edge - 24);
        });
        if (count) await close.hover();
        await expect(notices).toHaveCount(count);
        if (count === 2) await expect(notices.last()).toHaveAttribute("data-expanded", "true");
        await page.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        await expect(tabs[selected]).toHaveAttribute("aria-pressed", "true");
        await expect(tabs[selected]).toHaveCSS("text-decoration-line", "underline");
        if (selected === 3) {
          const inset = await status.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getBoundingClientRect().left - el.getBoundingClientRect().left;
          });
          expect.soft(inset, "space between Funds guidance and the card border").toBeGreaterThanOrEqual(8);
        }
        for (const target of [...tabs, ...await notices.locator("[data-close-button]").all()]) {
          const clear = await target.evaluate(el => {
            const r = el.getBoundingClientRect();
            if (r.height < 44 || r.width < 44) return false;
            // Sample the perimeter inside the rounded tabs and circular Close.
            const middle = r.top + r.height / 2;
            const radius = Math.min(r.height / 2, r.width / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius));
            return [r.top + 2, middle, r.bottom - 2].every(y => {
              const inset = y === middle ? 2 : Math.max(5, radius);
              return [r.left + inset, r.left + r.width / 2, r.right - inset].every(x => el.contains(document.elementFromPoint(x, y)));
            });
          });
          expect.soft(clear, (await target.innerText()) + " reachable with " + names[selected] + " and " + count).toBe(true);
        }
        if (selected === 1 || selected === 2) {
          const coverage = main.getByText(TERMINAL.coverage, { exact: true });
          expect.soft(await coverage.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return Array.from(range.getClientRects()).every(r =>
              [r.left + 1, r.left + r.width / 2, r.right - 1].every(x =>
                el.contains(document.elementFromPoint(x, r.top + r.height / 2))));
          }), "read the limit on recent history").toBe(true);
        }
        const covered = await status.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Array.from(range.getClientRects()).flatMap(r => {
            const y = r.top + r.height / 2;
            return [r.left + 1, r.left + r.width / 2, r.right - 1].filter(x =>
              document.elementFromPoint(x, y)?.closest("[data-sonner-toast]"));
          });
        });
        expect.soft(covered, names[selected] + " wallet guidance").toEqual([]);
        if (count) {
          expect.soft(await status.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return Array.from(range.getClientRects()).every(r =>
              [r.left + 1, r.right - 1].every(x => el.contains(document.elementFromPoint(x, r.bottom - 2))));
          }), names[selected] + " guidance above navigation").toBe(true);
        }
      };
      await review(0, 1);
      for (let tick = 0; tick < 12 && await notices.count() === 1; tick++) await page.clock.runFor(1000);
      await expect(notices.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
      await review(0, 2);
      if (width === 320 && size === 200) {
        for (const message of await notices.locator("[data-content]").all()) {
          const lines = await message.evaluate(el =>
            el.clientHeight / parseFloat(getComputedStyle(el.querySelector("[data-title]")!).lineHeight));
          expect.soft(lines, "two full lines beside Close").toBeGreaterThanOrEqual(2);
          if (await message.evaluate(el => el.scrollHeight > el.clientHeight)) {
            await expect(message).toHaveAttribute("tabindex", "0");
            await message.press("End");
            await expect.poll(() => message.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
          }
        }
      }
      await tabs[0].focus();
      for (const index of [1, 2, 3]) {
        await page.keyboard.press("Tab");
        await expect(tabs[index]).toBeFocused();
        await page.keyboard.press("Enter");
        await review(index, 2);
        await expect(tabs[index]).toBeFocused();
        await expect(tabs[index]).toHaveCSS("outline-style", "solid");
      }
      await tabs[1].hover();
      const before = (await tabs[1].boundingBox())!;
      await page.mouse.down();
      await page.evaluate(() => window.dispatchEvent(new Event("resize")));
      expect(await tabs[1].boundingBox()).toEqual(before);
      await page.mouse.up();
      await review(1, 2);
      await close.click();
      await expect(notices).toHaveCount(1);
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(1);
      await review(1, 1);
      await close.click();
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
      await review(1, 0);
      await expect(page).toHaveURL(/\/trading\/UnitVQ/);
      await expect(price).toHaveValue("0.80");
      await expect(amount).toHaveValue("8");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

test.describe("Advanced chart retry at quadruple text", () => {
  test.use({ reducedMotion: "reduce" });
  for (const width of [320, 1280]) for (const theme of ["dark", "light"]) {
    test(`${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 720 : 800 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      let recovered = false;
      await page.route("**/datafeed/gateway/history?**", route => recovered
        ? route.fulfill({ json: {
          s: "ok", t: [1758470400, 1758556800], o: [2, 3], h: [3, 4], l: [1, 2], c: [3, 4], v: [10, 20],
        } })
        : route.fulfill({ status: 503, body: "" }));
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1&chartFeed=1");
      await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await price.fill("0.80");
      await amount.fill("8");
      const notices = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = notices.first().locator("[data-close-button]");
      await close.hover();
      const stacked = theme === "dark";
      if (stacked) {
        for (let tick = 0; tick < 12 && await notices.count() === 1; tick++) await page.clock.runFor(1000);
        await expect(notices.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
      }
      const intervals = main.getByRole("group", { name: CHART_COPY.interval });
      const daily = intervals.getByRole("button", { name: "1D", exact: true });
      await daily.press("Enter");
      await expect(daily).toHaveAttribute("aria-pressed", "true");
      const error = main.getByRole("alert").filter({ hasText: CHART_COPY.failed });
      const retry = main.getByRole("button", { name: CHART_COPY.retry, exact: true });
      await expect(error).toHaveText(CHART_COPY.failed);
      await expect(retry).toHaveAccessibleDescription(CHART_COPY.failed);
      const chart = main.locator("[data-price-chart]");
      const clipped = await chart.evaluate(el => {
        const r = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el.querySelector("[data-chart-retry]")!);
        return Array.from(range.getClientRects()).filter(line =>
          line.left < Math.max(0, r.left) || line.right > Math.min(innerWidth, r.right)).length;
      });
      expect.soft(clipped, "the entire explanation and retry label fit the chart width").toBe(0);
      // The user can also Tab straight from the selected interval without
      // scrolling through the explanation first.
      await daily.scrollIntoViewIfNeeded();
      await daily.press("Tab");
      await expect(retry).toBeFocused();
      if (stacked) await close.hover();
      const direct = await retry.evaluate(async el => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const box = el.getBoundingClientRect();
        const bar = document.querySelector("nav.sticky")?.getBoundingClientRect();
        const bottom = bar?.height ? bar.top : innerHeight;
        const header = document.querySelector("header")!.getBoundingClientRect();
        const cards = document.querySelectorAll('[data-sonner-toast][data-visible="true"][data-removed="false"]');
        return {
          clear: box.top - 4 >= Math.max(0, header.bottom) && box.bottom + 4 <= bottom,
          overlap: Array.from(cards).some(card => {
            const r = card.getBoundingClientRect();
            return r.left < box.right + 4 && r.right > box.left - 4 &&
              r.top < box.bottom + 4 && r.bottom > box.top - 4;
          }),
        };
      });
      expect.soft(direct.clear, "the full outline clears both navigation bars").toBe(true);
      expect.soft(direct.overlap, "the full outline clears the messages").toBe(false);
      await page.keyboard.press("Shift+Tab");
      await expect(daily).toBeFocused();
      // The enlarged explanation may span several screens. Read each line
      // by scrolling vertically between the header, messages and phone bar.
      const lines = await error.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects()).map(line => ({
          x: line.left, right: line.right, y: line.top + line.height / 2 + scrollY,
        }));
      });
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        const visible = await error.evaluate(async (el, row) => {
          const nav = document.querySelector("nav.sticky")?.getBoundingClientRect();
          const bottom = nav?.height ? nav.top : innerHeight;
          window.scrollBy(0, row.y - scrollY - bottom + 90);
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          return [row.x + 1, (row.x + row.right) / 2, row.right - 1].every(x =>
            el.contains(document.elementFromPoint(x, row.y - scrollY)));
        }, line);
        expect.soft(visible, "can read each line of the failed history request").toBe(true);
      }
      await intervals.getByRole("button").last().press("Tab");
      await expect(retry).toBeFocused();
      await close.hover();
      await expect(notices).toHaveCount(stacked ? 2 : 1);
      if (stacked) await expect(notices.last()).toHaveAttribute("data-expanded", "true");
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      const target = await retry.evaluate(el => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          font: parseFloat(style.fontSize),
          outline: parseFloat(style.outlineWidth),
          width: r.width,
          height: r.height,
          clear: [r.top + 2, r.top + r.height / 2, r.bottom - 2].every(y =>
            el.contains(document.elementFromPoint(r.left + r.width / 2, y))),
        };
      });
      expect.soft(await retry.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length;
      }), "the short retry label fits on one line").toBe(1);
      expect.soft(target.font).toBeGreaterThanOrEqual(52);
      expect.soft(target.outline).toBeGreaterThanOrEqual(2);
      expect.soft(target.height).toBeGreaterThanOrEqual(44);
      expect.soft(target.width).toBeGreaterThanOrEqual(44);
      expect.soft(target.clear, "Tab reaches Try again clear of notices and navigation").toBe(true);
      recovered = true;
      if (stacked) await page.keyboard.press("Enter");
      else await retry.click();
      await expect(main.getByRole("img", { name: /Unit\/VQ/ })).toBeVisible({ timeout: 1500 });
      await expect(daily).toBeFocused();
      await expect(daily).toHaveAttribute("aria-pressed", "true");
      await expect(retry).toHaveCount(0);
      await expect(error).toHaveCount(0);
      await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
      await expect(price).toHaveValue("0.80");
      await expect(amount).toHaveValue("8");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 1280]) {
    for (const text of [100, 200, 400]) {
      test(`Markets wallet discovery with several extensions in ${theme} at ${width}px and ${text}%`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.goto("/markets");
        await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
        const opener = page.getByRole("main").getByRole("button", { name: TERMS.connectWallet, exact: true });
        await opener.press("Enter");
        const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
        const retry = dialog.getByRole("button", { name: CONNECT_WALLET.recheck });
        await expect(retry).toBeVisible();
        await dialog.evaluate(async el => {
          await document.fonts.ready;
          await Promise.all(el.getAnimations().map(a => a.finished));
          if (document.documentElement.dataset.theme === "dark") el.parentElement!.style.scrollbarGutter = "stable";
        });
        const inject = async (available: boolean) => page.evaluate(ready => {
          const unexpected = async () => {
            document.documentElement.dataset.unexpectedWalletRequest = "true";
            throw new Error("Wallet discovery must not request access");
          };
          const wallet = { enable: unexpected, signer: { signPayload: unexpected, signRaw: unexpected } };
          Object.assign(window, { injectedWeb3: {
            talisman: ready ? wallet : {}, "subwallet-js": wallet, "polkadot-js": wallet,
          } });
        }, available);
        await inject(true);
        await retry.press("Enter");
        const first = dialog.getByRole("button", { name: "Talisman", exact: true });
        await expect(first).toBeFocused();
        await expect(first).toHaveCSS("outline-width", "2px");
        const checkFocus = async () => {
          const box = (await first.boundingBox())!;
          expect.soft(box.y, "top of the focus ring").toBeGreaterThanOrEqual(4);
          expect.soft(box.y + box.height, "bottom of the focus ring").toBeLessThanOrEqual(716);
        };
        await checkFocus();
        const inspect = async (name: string, ready: boolean) => {
          const choice = dialog.getByRole("button", { name, exact: true });
          await expect(choice).toBeEnabled({ enabled: ready });
          await expect(choice).toHaveAccessibleDescription(ready ? CONNECT_WALLET.detected : CONNECT_WALLET.unavailable);
          const label = choice.getByText(name, { exact: true });
          await expect(label).toBeVisible();
          const layout = await label.evaluate(el => {
            const button = el.closest("button")!;
            button.scrollIntoView({ block: "center", behavior: "instant" });
            const box = button.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = Array.from(range.getClientRects()).filter(r => r.width);
            const words = new Map<number, string>();
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              const chars = node.textContent!;
              for (let i = 0; i < chars.length; i++) {
                range.setStart(node, i);
                range.setEnd(node, i + 1);
                const y = Math.round(range.getBoundingClientRect().top);
                words.set(y, (words.get(y) ?? "") + chars[i]);
              }
            }
            return {
              words: [...words.values()],
              rows: new Set(lines.map(r => Math.round(r.top))).size,
              size: parseFloat(getComputedStyle(el).fontSize),
              target: Math.min(box.width, box.height),
              fits: box.left >= 0 && box.right <= innerWidth && button.scrollWidth <= button.clientWidth + 1 &&
                lines.every(r => r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom),
            };
          });
          expect.soft(layout.target).toBeGreaterThanOrEqual(44);
          expect.soft(layout.size).toBeGreaterThanOrEqual(14 * text / 100);
          expect.soft(layout.fits, name).toBe(true);
          if (name === "Talisman" || text === 100 || width === 1280) expect.soft(layout.rows, name).toBe(1);
          if (text === 400 && width === 320 && name !== "Talisman") {
            const parts = name === "SubWallet" ? ["Sub", "Wallet"] : ["Polkadot", ".js"];
            expect.soft(layout.words).toEqual(layout.rows === 1 ? [name] : parts);
          }
          if (width === 375 && text === 400 && theme === "light") expect.soft(layout.rows, name).toBe(1);
          if (text === 100) {
            await expect(choice.locator("svg")).toBeVisible();
            if (ready) await expect(choice.getByText("›")).toBeVisible();
          }
        };
        await inspect("Talisman", true);
        await inspect("SubWallet", true);
        await inspect("Polkadot.js", true);
        // The first extension disappears after discovery, before the user returns to it.
        await inject(false);
        await first.press("Enter");
        const check = dialog.getByRole("button", { name: CONNECT_WALLET.checkWallets });
        await expect(check).toBeFocused();
        await inspect("Talisman", false);
        const guidance = first.getByText(CONNECT_WALLET.unavailable, { exact: true });
        await expect(guidance).toBeVisible();
        const colours = await guidance.evaluate(el => {
          const button = getComputedStyle(el.closest("button")!);
          const panel = getComputedStyle(el.closest('[role="dialog"]')!);
          return {
            ink: getComputedStyle(el).color, opacity: button.opacity,
            fill: button.backgroundColor === "rgba(0, 0, 0, 0)" ? panel.backgroundColor : button.backgroundColor,
          };
        });
        expect.soft(colours.opacity, "keep the recovery instruction at full contrast").toBe("1");
        expect.soft(contrast(colours.ink, colours.fill)).toBeGreaterThanOrEqual(4.5);
        await check.press("Enter");
        await expect(dialog.getByText(CONNECT_WALLET.someMissing)).toBeVisible();
        await page.keyboard.press("Tab");
        await expect(dialog.getByRole("button", { name: "SubWallet", exact: true })).toBeFocused();
        await inject(true);
        await check.press("Enter");
        await expect(first).toBeFocused();
        await expect(check).toHaveCount(0);
        await checkFocus();
        await inspect("Talisman", true);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
        await expect(page.locator("html")).not.toHaveAttribute("data-unexpected-wallet-request", "true");
      });
    }
  }
}

for (const mobile of [false, true]) {
  test.describe(`Wallet setup download names on ${mobile ? "mobile" : "desktop"}`, () => {
    if (mobile) test.use({ userAgent: "Mozilla/5.0 (iPhone)", isMobile: true, hasTouch: true });
    for (const theme of ["light", "dark"]) {
      for (const width of [320, 375, 1280]) {
        test(`keeps product words readable in ${theme} at ${width}px`, async ({ page }) => {
          await page.setViewportSize({ width, height: 720 });
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.route("https://**/*", route => route.abort());
          await page.routeWebSocket("wss://**/*", socket => socket.close());
          await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
          await page.goto("/markets");
          const start = page.url();
          const opener = page.getByRole("main").getByRole("button", { name: TERMS.connectWallet, exact: true });
          await opener.press("Enter");
          const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
          await expect(dialog.getByRole("heading", { name: CONNECT_WALLET.getWallet })).toBeVisible();
          await dialog.evaluate(async el => {
            await document.fonts.ready;
            await Promise.all(el.getAnimations().map(a => a.finished));
          });
          await expect(dialog.getByRole("listitem")).toHaveCount(3);
          await expect(dialog.getByText(mobile ? CONNECT_WALLET.mobileStep : CONNECT_WALLET.returnStep)).toBeVisible();
          const downloads = mobile ? ["nova", "subwallet"] as const : ["talisman", "subwallet", "polkadotJs"] as const;
          await expect(dialog.getByRole("link")).toHaveCount(downloads.length);
          for (const size of [100, 200, 400]) {
            await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
            await dialog.getByRole("button", { name: SHELL.close, exact: true }).focus();
            const steps = dialog.getByRole("listitem");
            const split = await steps.evaluateAll(items => items.flatMap(item => {
              const node = item.firstChild!;
              const text = node.textContent!;
              const range = document.createRange();
              return [...text.matchAll(/\S+/g)].filter(match => {
                range.setStart(node, match.index!);
                range.setEnd(node, match.index! + match[0].length);
                return new Set(Array.from(range.getClientRects(), r => Math.round(r.top))).size > 1;
              }).map(match => match[0]);
            }));
            expect.soft(split, "setup words at " + size + "%").toEqual([]);
            await expect(steps.first()).toHaveCSS("list-style-type", "decimal");
            expect.soft(await steps.first().evaluate(el => parseFloat(getComputedStyle(el).fontSize)))
              .toBeGreaterThanOrEqual(14 * size / 100);
            for (const key of downloads) {
              const name = WALLET_NAMES[key];
              await page.keyboard.press("Tab");
              const link = dialog.getByRole("link", { name, exact: true });
              await expect(link).toBeFocused();
              await expect(link).toHaveAttribute("href", WALLET_DOWNLOADS[key]);
              await expect(link).toHaveAttribute("target", "_blank");
              await expect(link).toHaveAttribute("rel", "noopener noreferrer");
              await expect(link).toHaveCSS("outline-width", "2px");
              const view = await link.evaluate(el => {
                const rows = new Map<number, string>();
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                const range = document.createRange();
                for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                  const chars = node.textContent!;
                  for (let i = 0; i < chars.length; i++) {
                    range.setStart(node, i);
                    range.setEnd(node, i + 1);
                    const y = Math.round(range.getBoundingClientRect().top);
                    rows.set(y, (rows.get(y) ?? "") + chars[i]);
                  }
                }
                const box = el.getBoundingClientRect();
                const panel = el.closest('[role="dialog"]')!;
                const style = getComputedStyle(el);
                return {
                  lines: [...rows.values()].map(s => s.trim()).filter(Boolean),
                  ring: box.left >= 4 && box.right <= innerWidth - 4 && box.top >= 4 && box.bottom <= innerHeight - 4,
                  underline: style.textDecorationLine, size: parseFloat(style.fontSize),
                  target: Math.min(box.width, box.height),
                  fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                    panel.scrollWidth <= panel.clientWidth + 1 && panel.parentElement!.scrollWidth <= panel.parentElement!.clientWidth + 1,
                };
              });
              expect.soft(view.underline).toContain("underline");
              expect.soft(view.ring, name + " focus at " + size + "%").toBe(true);
              expect.soft(view.target).toBeGreaterThanOrEqual(44);
              expect.soft(view.size).toBeGreaterThanOrEqual(14 * size / 100);
              expect.soft(view.fits, name).toBe(true);
              const parts = key === "polkadotJs" ? ["Polkadot", ".js"] : key === "subwallet" ? ["Sub", "Wallet"] : name.split(" ");
              const narrow = size === 400 && width === 320;
              expect.soft(view.lines, name + " at " + size + "%").toEqual(narrow && view.lines.length > 1 ? parts : [name]);
            }
          }
          await page.keyboard.press("Tab");
          const retry = dialog.getByRole("button", { name: CONNECT_WALLET.recheck });
          await expect(retry).toBeFocused();
          await retry.press("Enter");
          await expect(dialog.getByText(CONNECT_WALLET.notFound)).toBeVisible();
          await expect(dialog.getByRole("link")).toHaveCount(downloads.length);
          await page.evaluate(() => {
            const unexpected = async () => {
              document.documentElement.dataset.unexpectedWalletRequest = "true";
              throw new Error("Discovery must not request wallet access");
            };
            Object.assign(window, { injectedWeb3: {
              "subwallet-js": { enable: unexpected, signer: { signPayload: unexpected, signRaw: unexpected } },
            } });
          });
          await retry.press("Enter");
          const detected = dialog.getByRole("button", { name: WALLET_NAMES.subwallet, exact: true });
          await expect(detected).toBeFocused();
          await expect(detected).toHaveAccessibleDescription(CONNECT_WALLET.detected);
          await expect(dialog.getByRole("link")).toHaveCount(0);
          await expect(page.locator("html")).not.toHaveAttribute("data-unexpected-wallet-request", "true");
          expect(page.context().pages()).toHaveLength(1);
          expect(page.url()).toBe(start);
          await page.keyboard.press("Escape");
          await expect(dialog).toHaveCount(0);
          await expect(opener).toBeFocused();
        });
      }
    }
  });
}

for (const width of [320, 375, 768, 1280]) {
  test.describe(`Wallet discovery during recheck at ${width}px`, () => {
    if (width < 768) test.use({ userAgent: "Mozilla/5.0 (iPhone)", isMobile: true, hasTouch: true });
    for (const theme of ["light", "dark"]) {
      test(`keeps keyboard focus in ${theme} when a wallet arrives during Space`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        // Advance the real provider poll while the key is held, independent of runner speed.
        const start = new Date("2026-01-01T00:00:00Z");
        await page.clock.install({ time: start });
        await page.clock.pauseAt(new Date(start.getTime() + 1000));
        await page.goto("/markets");
        const url = page.url();
        const opener = page.getByRole("main").getByRole("button", { name: TERMS.connectWallet, exact: true });
        await opener.press("Enter");
        const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
        const retry = dialog.getByRole("button", { name: CONNECT_WALLET.recheck });
        await expect(retry).toBeVisible();
        await page.clock.runFor(300);
        await retry.press("Enter");
        await expect(dialog.getByText(CONNECT_WALLET.notFound)).toBeVisible();
        await expect(retry).toBeFocused();
        await page.keyboard.down("Space");
        await page.evaluate(() => {
          const unexpected = async () => {
            document.documentElement.dataset.unexpectedWalletRequest = "true";
            throw new Error("Discovery must not request wallet access");
          };
          Object.assign(window, { injectedWeb3: { "subwallet-js": { enable: unexpected } } });
        });
        await page.clock.runFor(550);
        const choice = dialog.getByRole("button", { name: WALLET_NAMES.subwallet, exact: true });
        await expect(choice).toBeVisible();
        await expect(dialog.getByText(CONNECT_WALLET.notFound)).toHaveCount(0);
        expect(await retry.evaluateAll(nodes => nodes.includes(document.activeElement as HTMLElement)),
          "focused recheck remains until Space is released").toBe(true);
        await page.keyboard.up("Space");
        await expect(choice).toBeFocused();
        await expect(choice).toHaveAccessibleDescription(CONNECT_WALLET.detected);
        await expect(choice).toHaveCSS("outline-width", "2px");
        await expect(retry).toHaveCount(0);
        await expect(page.locator("html")).not.toHaveAttribute("data-unexpected-wallet-request", "true");
        expect(page.url()).toBe(url);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
      });
    }
  });
}

test("Wallet recheck requires a fresh Enter before selecting the detected wallet", async ({ page }) => {
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("/markets");
  const opener = page.getByRole("main").getByRole("button", { name: TERMS.connectWallet, exact: true });
  await opener.press("Enter");
  const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
  const retry = dialog.getByRole("button", { name: CONNECT_WALLET.recheck });
  await retry.focus();
  await page.evaluate(() => {
    Object.assign(window, { injectedWeb3: { talisman: { enable: async () => {
      document.documentElement.dataset.walletRequests = String(Number(document.documentElement.dataset.walletRequests ?? 0) + 1);
      throw new Error("Fixture declined");
    } } } });
  });
  await page.keyboard.down("Enter");
  const choice = dialog.getByRole("button", { name: WALLET_NAMES.talisman, exact: true });
  await expect(choice).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(page.locator("html")).not.toHaveAttribute("data-wallet-requests", /.+/, { timeout: 800 });
  await expect(choice).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-wallet-requests", "1");
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

for (const [width, height, theme] of [[320, 640, "light"], [1280, 720, "dark"]] as const) {
  test(`Grouped retry guidance beside a notice at ${width}px and 400% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const notice = page.locator('[data-sonner-toast][data-front="true"]').first();
    await expect(notice).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const group = main.getByRole("combobox", { name: TERMINAL.grouping });
    await group.selectOption("10");
    const panel = main.locator("[data-book-recovery]");
    const retry = panel.getByRole("button", { name: SHELL.tryAgain });
    await expect(retry).toBeEnabled();
    await group.press("Tab");
    await expect(retry).toBeFocused();
    await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
    await expect(notice).toBeVisible();
    await expect.configure({ soft: true }).poll(() => retry.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.height >= 44 && r.width >= 44 && parseFloat(getComputedStyle(el).outlineWidth) >= 2 &&
        [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    }), { timeout: 1200 }).toBe(true);
    const hint = panel.getByText(TERMINAL.deepHint);
    expect.soft(await hint.evaluate(el => {
      const range = document.createRange();
      const word = "grouping.";
      const start = el.textContent!.indexOf(word);
      range.setStart(el.firstChild!, start);
      range.setEnd(el.firstChild!, start + word.length);
      return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth;
    }), "the fallback stays readable with the full stop").toBe(true);
    await page.keyboard.press("Shift+Tab");
    await expect(group).toBeFocused();
    await group.selectOption("1");
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

for (const [width, height, theme, scrolled] of [
  [320, 720, "dark"], [320, 568, "light"], [768, 720, "dark"], [768, 720, "light", true], [1280, 720, "light"],
] as const) {
  test(`Recent trades wording and retry during stacked notices at ${width} by ${height}${scrolled ? " after scrolling" : ""}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const stack = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
    const close = stack.first().locator("[data-close-button]");
    await close.hover();
    const panel = main.getByRole("region", { name: TERMINAL.recentTrades });
    const title = panel.getByRole("heading");
    if (scrolled) {
      const funds = main.getByRole("group", { name: HISTORY.lists }).getByRole("button", { name: TERMS.funds, exact: true });
      await funds.press("Enter");
      await expect(funds).toHaveAttribute("aria-pressed", "true");
      await close.hover();
    }
    const retry = panel.getByRole("button", { name: TERMINAL.checkTrades });
    for (let tick = 0; tick < 12 && (await stack.count() < 2 || !(await retry.count())); tick++) {
      await page.clock.runFor(1000);
    }
    await expect(stack).toHaveCount(2);
    await expect(panel.getByRole("alert")).toHaveText(TERMINAL.tradesFailed);
    await page.evaluate(() => document.fonts.ready);
    await title.focus();
    await page.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    for (const item of [retry, title]) {
      if (item === title) {
        if (width === 768) {
          // A trader can scroll the action clear of the bottom edge before retrying.
          if (scrolled) await retry.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 96));
          await page.evaluate(() => new Promise(requestAnimationFrame));
          const overlap = await panel.evaluate(el => {
            const items = el.querySelectorAll("h2, [role=alert], button");
            return [...document.querySelectorAll('[data-sonner-toast][data-visible="true"]')].some(notice => {
              const box = notice.getBoundingClientRect();
              return [...items].some(item => {
                const r = item.getBoundingClientRect();
                return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
              });
            });
          });
          expect.soft(overlap, "the heading, failed read and retry clear the tablet messages").toBe(false);
        }
        await page.keyboard.press("Enter");
        await expect(title).toBeFocused();
      }
      await close.hover();
      await expect(stack.last()).toHaveAttribute("data-expanded", "true");
      await expect.configure({ soft: true }).poll(() => item.evaluate(el => {
        const r = el.getBoundingClientRect();
        return [r.top + 1, r.top + r.height / 2, r.bottom - 1].every(y =>
          el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
      }), { timeout: 1200, message: item.toString() + " is clear of both notices" }).toBe(true);
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test.describe("Advanced hourly time labels", () => {
  test.use({ reducedMotion: "reduce", timezoneId: "America/New_York" });
  for (const theme of ["light", "dark"]) for (const width of [320, 1280]) {
    const retry = (theme === "dark") === (width === 320);
    for (const count of [2, 48]) {
      const series = count === 2 ? "two hourly candles" : "long history with a gap";
      test(`${series} at ${width}px in ${theme} ${retry ? "after retry" : "on first load"}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.addInitScript(value => {
          localStorage.setItem("nova-theme", value);
          const paint = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (...args) {
            const [label, x] = args;
            if (label === "22" && this.textAlign === "center") this.canvas.dataset.day = label;
            if (/^\d\d:\d\d$/.test(label)) {
              // Measure the actual digits against the bitmap, including the canvas scale.
              const metrics = this.measureText(label);
              const { a, e } = this.getTransform();
              const left = a * (x - metrics.actualBoundingBoxLeft) + e;
              const right = a * (x + metrics.actualBoundingBoxRight) + e;
              this.canvas.dataset.hour = label;
              if (label === "16:00") this.canvas.dataset.firstHour = label;
              if (left < -0.5 || right > this.canvas.width + 0.5)
                this.canvas.dataset.clippedHour = [label, left, right, this.canvas.width].join(" ");
            }
            paint.apply(this, args);
          };
        }, theme);
        const times = Array.from({ length: count }, (_, i) => 1758470400 + 3600 * (i < 12 ? i : i + 2));
        let ready = !retry;
        await page.route("**/datafeed/gateway/history?**", route => ready
          ? route.fulfill({ json: {
            s: "ok", t: times, o: times.map(() => 2), h: times.map(() => 4), l: times.map(() => 1),
            c: times.map((_, i) => 3 + i % 2), v: times.map(() => 10),
          } })
          : route.fulfill({ status: 503, body: "" }));
        await page.goto("/trading/UnitVQ?view=simple&marketNotice=1&chartFeed=1");
        await page.evaluate(() => document.documentElement.style.fontSize = "200%");
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        if (retry) {
          const again = main.getByRole("button", { name: CHART_COPY.retry });
          await expect(again).toHaveAccessibleDescription(CHART_COPY.failed);
          ready = true;
          await again.press("Enter");
        }
        const chart = main.getByRole("img", { name: /Unit\/VQ.*1h/ });
        await expect(main.locator("[data-chart-coverage] time")).toHaveText("2025-09-21 16:00:00");
        await page.evaluate(() => document.fonts.ready);
        const summary = main.getByText(CHART_COPY.closes, { exact: true });
        if (count > 2) await expect(main.getByText(TRADE_VIEW.gaps)).toBeVisible();
        await expect(chart.getByRole("link")).toBeVisible();
        await summary.focus();
        await page.keyboard.press("Enter");
        const prices = main.getByRole("region", { name: /Unit\/VQ.*1h/ });
        await expect(prices.locator("time")).toHaveCount(count);
        await expect(prices.locator("time").last()).toHaveText("2025-09-21 16:00:00");
        await page.keyboard.press("Tab");
        await expect(prices).toBeFocused();
        const clear = async () => {
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)))));
          expect.soft(await chart.locator("canvas[data-clipped-hour]").evaluateAll(nodes =>
            nodes.map(node => node.getAttribute("data-clipped-hour"))), "the hour must not lose its first or last digit").toEqual([]);
        };
        for (const [i, size] of [200, 100, 400, 200].entries()) {
          if (i > 0)
            await chart.evaluate(el => el.querySelectorAll("canvas").forEach(canvas => {
              delete canvas.dataset.firstHour;
              delete canvas.dataset.day;
            }));
          await page.evaluate(value => document.documentElement.style.fontSize = value + "%", size);
          if (count === 2) await expect(chart.locator("canvas[data-hour]")).toBeVisible();
          await clear();
          if (count === 2) await expect.soft(chart.locator("canvas[data-first-hour]")).toBeVisible({ timeout: 900 });
          if (count === 48 && size === 200 && width === 320)
            await expect.soft(chart.locator("canvas[data-day]")).toBeVisible({ timeout: 900 });
          await expect(prices).toBeFocused();
        }
      });
    }
  }

  test("UTC hour stays accurate through a skipped local hour", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(() => {
      const paint = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        if (/^\d\d:\d\d$/.test(args[0])) this.canvas.dataset.hours = (this.canvas.dataset.hours ?? "") + args[0] + " ";
        paint.apply(this, args);
      };
    });
    // New York has no local 02:00 that day. Both UTC hours still exist.
    const start = Date.parse("2026-03-08T02:00:00Z") / 1000;
    await page.route("**/datafeed/gateway/history?**", route => route.fulfill({ json: {
      s: "ok", t: [start, start + 3600], o: [2, 3], h: [3, 4], l: [1, 2], c: [3, 4], v: [10, 20],
    } }));
    await page.goto("/trading/UnitVQ?view=simple&chartFeed=1");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await expect(main.locator("[data-chart-coverage] time")).toHaveText("2026-03-08 02:00:00");
    const ticks = main.locator("canvas[data-hours]");
    await expect(ticks).toHaveAttribute("data-hours", /03:00/);
    await expect(ticks).toHaveAttribute("data-hours", /02:00/, { timeout: 1000 });
  });
});

test.describe("Phone navigation with hidden scrollbars", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["dark", "light"]) for (const size of [100, 200, 400]) {
    test(`links and current page in ${theme} at ${size}%`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
      const notices = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = notices.first().locator("[data-close-button]");
      await close.hover();
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; } nav { scrollbar-width: none; }` });
      await page.evaluate(() => document.fonts.ready);
      const bar = page.locator("nav.sticky");
      const cue = bar.locator("[data-nav-scroll-cue]");
      const links = bar.getByRole("link");
      await expect(links).toHaveCount(4);
      const check = async (height: number, count: number) => {
        await page.setViewportSize({ width: 320, height });
        await page.evaluate(() => window.scrollTo(0, 0));
        if (count) {
          await close.hover();
          await expect(notices).toHaveCount(count);
          if (count > 1) await expect(notices.last()).toHaveAttribute("data-expanded", "true");
          await checkWalletBeforeFocus(page);
          await expect(page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable })).toBeInViewport();
          for (const dismiss of await notices.locator("[data-close-button]").all()) {
            await expect(dismiss).toBeInViewport({ ratio: 1 });
            await dismiss.click({ trial: true, timeout: 1800 });
          }
        }
        const overflow = await bar.evaluate(el => el.scrollHeight > el.clientHeight + 1);
        if (overflow) {
          await expect(cue).toBeInViewport({ ratio: 1, timeout: 1200 });
          await expect(cue).toContainText("Scroll");
          await expect(cue).toContainText(TERMS.trade);
        } else await expect(cue).toBeHidden();
        expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      };
      await check(568, 1);
      for (let tick = 0; tick < 12 && await notices.count() === 1; tick++) await page.clock.runFor(1000);
      await check(568, 2);
      if (size === 400) {
        const r = (await links.first().boundingBox())!;
        const x = r.x + r.width / 2;
        const y = r.y + r.height - 8;
        const touch = await page.context().newCDPSession(page);
        await bar.evaluate(el => el.addEventListener("scrollend", () => el.setAttribute("data-pan-complete", ""), { once: true }));
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (const d of [8, 16, 28, 44, 60, 80])
          await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - d }] });
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await expect(bar).toHaveAttribute("data-pan-complete", "");
        await touch.detach();
        expect(await bar.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        await expect(cue).toBeInViewport({ ratio: 1 });
        await expect(page).toHaveURL(/trading\/UnitVQ/);
      }
      // Return by keyboard after touch so the focus ring is expected.
      await links.nth(1).focus();
      await page.keyboard.press("Shift+Tab");
      for (let i = 0; i < 4; i++) {
        if (i) await page.keyboard.press("Tab");
        const link = links.nth(i);
        await expect(link).toBeFocused();
        await expect(link).toBeInViewport({ ratio: 1 });
        expect(await link.evaluate((el, minimum) => {
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return parseFloat(style.fontSize) >= minimum && box.height >= 48 && box.width >= 44 &&
            el.scrollWidth <= el.clientWidth && style.outlineStyle !== "none" &&
            [box.left + 4, box.right - 4].every(x => el.contains(document.elementFromPoint(x, box.top + box.height / 2)));
        }, 14 * size / 100)).toBe(true);
        if (size === 400) await expect(cue).toBeInViewport({ ratio: 1 });
      }
      await check(844, 2);
      await close.tap();
      await expect(notices).toHaveCount(1);
      await close.press("Enter");
      await expect(notices).toHaveCount(0);
      await check(844, 0);
      if (size === 400) {
        // At 10rem the bar has room for two columns without the cue.
        await page.setViewportSize({ width: 640, height: 720 });
        await expect.soft(cue).toBeHidden({ timeout: 1200 });
        await expect.soft.poll(() => bar.evaluate(el => el.scrollHeight <= el.clientHeight + 1), { timeout: 1000 }).toBe(true);
        await page.setViewportSize({ width: 320, height: 844 });
        await expect(cue).toBeInViewport({ ratio: 1 });
      }
      await links.last().tap();
      await expect(page).toHaveURL(/\/wallet/);
    });
  }
});

test.describe("Selected trading view while reading notices", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 320, height: 720 } });
  for (const theme of ["light", "dark"]) {
    test(`identify Advanced after enlarging the older message in ${theme}`, async ({ page }) => {
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      const main = page.getByRole("main");
      const views = main.getByRole("group", { name: TRADE_VIEW.title, exact: true });
      const advanced = views.getByRole("button", { name: TERMS.advanced, exact: true });
      await advanced.click();
      const price = main.getByRole("group", { name: TERMINAL.buyForm, exact: true })
        .getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      await price.fill("0.80");
      const cards = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      await expect(cards).toHaveCount(1);
      await cards.first().hover();
      for (let tick = 0; tick < 12 && await cards.count() === 1; tick++) await page.clock.runFor(1000);
      await expect(cards).toHaveCount(2);
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      const older = cards.last();
      await cards.first().locator("[data-close-button]").hover();
      await expect(older).toHaveAttribute("data-expanded", "true");
      await older.focus();
      await page.keyboard.press("Tab");
      const close = older.locator("[data-close-button]");
      await expect(close).toBeFocused();
      await expect(older).toHaveAttribute("data-expanded", "true");
      await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
      await page.evaluate(() => document.fonts.ready);
      await views.evaluate(el => el.scrollIntoView({ block: "start" }));
      await page.clock.runFor(150);
      await cards.first().locator("[data-close-button]").hover();
      await expect(older).toHaveAttribute("data-expanded", "true");
      await expect(close).toBeFocused();
      await expect(cards).toHaveCount(2);
      await expect(advanced).toHaveAttribute("aria-pressed", "true");
      const words = await advanced.evaluate(renderedWords);
      expect.soft(words.filter(w => w.clear).map(w => w.word),
        "show the selected view in words while both messages are open").toContain(TERMS.advanced);
      await close.press("Enter");
      await expect(cards).toHaveCount(1);
      await cards.first().locator("[data-close-button]").press("Enter");
      await expect(cards).toHaveCount(0);
      await expect(advanced).toHaveAttribute("aria-pressed", "true");
      await expect(price).toHaveValue("0.80");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

test.describe("Trading view labels beside market messages", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 720 } });
  for (const theme of ["light", "dark"]) {
    test(`read the selected view without losing either draft in ${theme}`, async ({ page }) => {
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.clock.install();
      await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
      const main = page.getByRole("main");
      const views = main.getByRole("group", { name: TRADE_VIEW.title, exact: true });
      const advanced = views.getByRole("button", { name: TERMS.advanced, exact: true });
      const simple = views.getByRole("button", { name: TERMS.simple, exact: true });
      const amount = main.getByRole("textbox").first();
      await amount.fill("12.3");
      await advanced.click();
      const price = main.getByRole("group", { name: TERMINAL.buyForm, exact: true })
        .getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      await price.fill("0.80");
      const cards = page.locator('[data-sonner-toast][data-visible="true"][data-removed="false"]');
      const close = cards.first().locator("[data-close-button]");
      await expect(cards).toHaveCount(1);
      await close.hover();
      await page.evaluate(() => document.fonts.ready);
      const read = async (size: number, offset: number) => {
        // Measure from the visible page edge below the sticky desktop header.
        await views.evaluate((el, top) => {
          const header = document.querySelector("header")!;
          const inset = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().height : 0;
          window.scrollBy(0, el.getBoundingClientRect().top - inset - top);
        }, offset);
        await page.clock.runFor(100);
        await close.hover();
        const words = await advanced.evaluate(renderedWords);
        expect.soft(words.filter(w => w.clear).map(w => w.word),
          "selected at " + size + "% and " + offset + "px from top").toContain(TERMS.advanced);
        expect(await advanced.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13 * size / 100);
        expect((await advanced.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await expect(advanced).toHaveAttribute("aria-pressed", "true");
        await expect(simple).toHaveAttribute("aria-pressed", "false");
      };
      for (const count of [1, 2]) {
        if (count === 2) {
          for (let tick = 0; tick < 12 && await cards.count() === 1; tick++) await page.clock.runFor(1000);
          await expect(cards.filter({ hasText: MARKET_SWITCH.failed })).toBeVisible();
        }
        for (const width of [1280, 320]) {
          await page.setViewportSize({ width, height: 720 });
          for (const size of [100, 200, 400]) {
            await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
            await read(size, 0);
            if (width === 320 && size === 400) await read(size, 130);
            await expect(cards).toHaveCount(count);
            if (count === 2) await expect(cards.last()).toHaveAttribute("data-expanded", "true");
            await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
            await expect(price).toHaveValue("0.80");
          }
        }
      }
      // At this scroll position only one row can clear the stack. Tabbing
      // to Simple must keep both focus and the selected Advanced label clear.
      await advanced.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(simple).toBeFocused();
      await page.clock.runFor(100);
      for (const button of [simple, advanced]) {
        const words = await button.evaluate(renderedWords);
        expect.soft(words.map(w => w.clear), "read both views on reverse Tab").toEqual([true]);
      }
      await expect(advanced).toHaveAttribute("aria-pressed", "true");
      await expect(cards).toHaveCount(2);
      await views.evaluate(el => el.scrollIntoView({ block: "start" }));
      await simple.focus();
      await page.keyboard.press("Tab");
      await expect(advanced).toBeFocused();
      await expect(advanced).toBeInViewport({ ratio: 1 });
      for (const button of [advanced, simple]) {
        if (button === simple) await page.keyboard.press("Shift+Tab");
        await expect(button).toBeFocused();
        await expect.soft(button).toHaveCSS("outline-style", "solid", { timeout: 500 });
        await expect.soft(button).toHaveCSS("outline-offset", "-4px", { timeout: 500 });
        expect.soft((await button.evaluate(renderedWords)).every(word => word.clear)).toBe(true);
      }
      await close.press("Enter");
      await expect(cards).toHaveCount(1);
      await close.press("Enter");
      await expect(cards).toHaveCount(0);
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.getByRole("alert").filter({ hasText: SHELL.connectionLabels.unavailable })).toBeInViewport();
      await expect(page.getByRole("banner").getByRole("button", { name: TERMS.connectWallet })).toBeVisible();
      await simple.click();
      await expect(simple).toHaveAttribute("aria-pressed", "true");
      await expect(amount).toHaveValue("12.3");
      await advanced.click();
      await expect(price).toHaveValue("0.80");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }

  test("keep the selected view under a held pointer when a message expires", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.clock.install();
    await page.goto("/trading/UnitVQ?view=simple&marketNotice=1");
    const views = page.getByRole("group", { name: TRADE_VIEW.title, exact: true });
    const advanced = views.getByRole("button", { name: TERMS.advanced, exact: true });
    await advanced.click();
    await page.addStyleTag({ content: "html { font-size: 400% !important; }" });
    await page.evaluate(() => document.fonts.ready);
    await views.evaluate(el => el.scrollIntoView({ block: "start" }));
    const messages = page.locator("[data-sonner-toast]");
    await expect(messages).toHaveCount(1);
    await advanced.hover();
    const before = (await advanced.boundingBox())!;
    await page.mouse.down();
    for (let tick = 0; tick < 20 && await messages.count(); tick++) await page.clock.runFor(500);
    await expect(messages).toHaveCount(0);
    expect(await advanced.boundingBox()).toEqual(before);
    expect(await advanced.evaluate((el, r) => el.contains(document.elementFromPoint(
      r.x + r.width / 2, r.y + r.height / 2)), before)).toBe(true);
    await page.mouse.up();
    await expect(advanced).toHaveAttribute("aria-pressed", "true");
  });
});
