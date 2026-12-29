import { expect, test, type Locator, type Page } from "@playwright/test";
import { TERMS } from "../../src/copy/terms";
import { TERMINAL } from "../../src/copy/terminal";
import { SHELL } from "../../src/copy/shell";
import { SIMPLE_TRADE as T } from "../../src/copy/simpleTrade";

/*
  The red-means-up setting recolours prices and nothing else. Read from the painted page, because
  the class names say nothing about which variable a class ends up with.
*/
const paint = (at: Locator, property: "color" | "background-color") =>
  at.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);

const inBoth = async (page: Page, read: () => Promise<string>) => {
  await page.evaluate(() => document.documentElement.setAttribute("data-updown", "greenup"));
  const greenUp = await read();
  await page.evaluate(() => document.documentElement.setAttribute("data-updown", "redup"));
  return { greenUp, redUp: await read() };
};

const GOOD = { dark: "rgb(12, 165, 100)", light: "rgb(8, 127, 76)" };
const FIGURE = { dark: "rgb(0, 230, 118)", light: "rgb(8, 127, 76)" };
const BAD = { dark: "rgb(255, 77, 77)", light: "rgb(164, 19, 19)" };

for (const theme of ["dark", "light"] as const) {
  const open = async (page: Page, query: string) => {
    await page.goto(`/e2e/layout/index.html?${query}`);
    await page.evaluate((name) => document.documentElement.setAttribute("data-theme", name), theme);
    // Buttons and links fade between colours. Read the end of the fade, not its first frame.
    await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
  };

  for (const width of [320, 1280]) {
    test(`Simple confirmation action labels stay readable, ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      for (const buy of [true, false]) {
        await open(page, buy ? "review=buy&funded" : "review=sell");
        const action = page.getByRole("dialog").getByRole("button", {
          name: buy ? T.buyButton("Unit") : T.sellButton("Unit"), exact: true,
        });
        await expect(action).toBeFocused();
        const label = theme === "dark" ? "rgb(6, 7, 10)" : "rgb(255, 255, 255)";
        const fills = buy ? { greenUp: GOOD[theme], redUp: BAD[theme] } : { greenUp: BAD[theme], redUp: GOOD[theme] };
        expect(await inBoth(page, () => paint(action, "color"))).toEqual({ greenUp: label, redUp: label });
        expect(await inBoth(page, () => paint(action, "background-color"))).toEqual(fills);
        await page.keyboard.press("Tab");
        await page.keyboard.press("Shift+Tab");
        await expect(action).toBeFocused();
        await expect(action).toHaveCSS("outline-width", "2px");
        await expect(action).toBeInViewport({ ratio: 0.99 });
        const clearance = await action.evaluate(button => {
          const box = button.getBoundingClientRect();
          const scroller = button.parentElement!;
          const left = scroller.getBoundingClientRect().left + scroller.clientLeft;
          const style = getComputedStyle(button);
          return Math.min(box.left - left, left + scroller.clientWidth - box.right)
            - parseFloat(style.outlineWidth) - parseFloat(style.outlineOffset);
        });
        expect(clearance).toBeGreaterThanOrEqual(0);
      }
    });

    test(`Advanced action labels stay readable with reversed prices, ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await open(page, "advancedWaiting&connected&reviewReady");
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      for (const buy of [true, false]) {
        if (!buy && width === 320) {
          await main.getByRole("button", { name: T.sell, exact: true }).press("Enter");
        }
        const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm });
        const action = form.getByRole("button", { name: buy ? T.buyButton("Unit") : T.sellButton("Unit"), exact: true });
        await form.getByRole("textbox", { name: "Price (VQ)" }).fill("1");
        const amount = form.getByRole("textbox", { name: "Amount (Unit)" });
        await amount.fill("0");
        await expect(action).toBeDisabled();
        await amount.fill("2");
        await expect(action).toBeEnabled({ timeout: 1200 });
        await action.hover();
        const label = theme === "dark" ? "rgb(6, 7, 10)" : "rgb(255, 255, 255)";
        const fills = buy ? { greenUp: GOOD[theme], redUp: BAD[theme] } : { greenUp: BAD[theme], redUp: GOOD[theme] };
        expect(await inBoth(page, () => paint(action, "color"))).toEqual({ greenUp: label, redUp: label });
        expect(await inBoth(page, () => paint(action, "background-color"))).toEqual(fills);
        await expect(action).toHaveCSS("color", label);
        await expect(action).toHaveCSS("filter", "none");
        await action.press("Shift+Tab");
        await page.keyboard.press("Tab");
        await expect(action).toBeFocused();
        await expect(action).toHaveCSS("outline-width", "2px");
        await expect(action).toHaveCSS("color", label);
        await expect(action).toBeInViewport({ ratio: 0.99 });
      }
    });
  }

  test(`wallet menu colours stay neutral for either price direction, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: theme === "light" ? 320 : 1280, height: 720 });
    await open(page, "header&connected");
    const wallet = page.getByRole("button", { name: new RegExp("^" + SHELL.wallet("")) });
    const marker = wallet.locator(".rounded-full");
    const muted = theme === "light" ? "rgb(87, 90, 96)" : "rgb(168, 173, 183)";
    const text = theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)";
    expect.soft(await inBoth(page, () => paint(marker, "background-color"))).toEqual({ greenUp: muted, redUp: muted });
    await wallet.press("Enter");
    const disconnect = page.getByRole("button", { name: SHELL.disconnect });
    await expect(disconnect).toBeVisible();
    expect.soft(await inBoth(page, () => paint(disconnect, "color"))).toEqual({ greenUp: text, redUp: text });
    await disconnect.hover();
    await expect(disconnect).toHaveCSS("color", text, { timeout: 750 });
  });

  test(`notice colours distinguish waiting from information, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: theme === "light" ? 320 : 1280, height: 720 });
    await open(page, "header&connected&unreadNotices");
    const bell = page.getByRole("button", { name: SHELL.noticesUnread(3) });
    const badge = bell.getByText("3", { exact: true });
    await expect(badge).toBeVisible();
    const amber = "rgb(255, 165, 0)";
    expect.soft(await paint(badge, "color")).toBe("rgb(6, 7, 10)");
    expect.soft(await paint(badge, "background-color")).toBe(amber);
    await bell.press("Enter");
    const panel = page.getByRole("dialog", { name: SHELL.notices });
    await expect(panel).toBeInViewport({ ratio: 1, timeout: 1000 });
    for (const name of ["Attention", "Loading", "Information"]) {
      const row = page.getByRole("listitem").filter({ hasText: name });
      const dot = row.locator(":scope > span[aria-hidden=true]");
      const color = name === "Information" ? "rgb(20, 143, 232)" : amber;
      expect.soft(await inBoth(page, () => paint(dot, "background-color"))).toEqual({ greenUp: color, redUp: color });
    }
    await panel.getByRole("button", { name: SHELL.closeNotices }).press("Enter");
    await expect(panel).toBeHidden();
  });

  for (const [result, mark, color] of [["traded", "✓", GOOD], ["InsufficientFunds", "×", BAD]] as const) {
    test(`the ${result} mark keeps its color, ${theme}`, async ({ page }) => {
      await open(page, `result=${result}`);
      const at = page.getByRole("dialog").getByText(mark, { exact: true });
      expect(await inBoth(page, () => paint(at, "color"))).toEqual({ greenUp: color[theme], redUp: color[theme] });
    });
  }

  test(`an error message keeps its color, ${theme}`, async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await open(page, "addFunds");
    await page.getByRole("button", { name: /copy/i }).click();
    const at = page.getByRole("alert");
    await expect(at).toBeVisible();
    expect(await inBoth(page, () => paint(at, "color"))).toEqual({ greenUp: BAD[theme], redUp: BAD[theme] });
  });

  test(`notice dots keep their colors, ${theme}`, async ({ page }) => {
    await open(page, "header&connected&notices");
    await page.getByRole("button", { name: SHELL.noticesRead }).click();
    for (const [name, color] of [["Success", GOOD], ["Error", BAD]] as const) {
      const dot = page.getByRole("listitem").filter({ hasText: name }).locator("span[aria-hidden]").first();
      expect(await inBoth(page, () => paint(dot, "background-color")), name).toEqual({ greenUp: color[theme], redUp: color[theme] });
    }
  });

  test(`the buy and sell buttons follow the side, ${theme}`, async ({ page }) => {
    // Which color a trade button takes is brand work. Until then it stays with the side's color.
    for (const [side, color, other] of [["buy", GOOD, BAD], ["sell", BAD, GOOD]] as const) {
      await open(page, `review=${side}`);
      const at = page.getByRole("dialog").getByRole("button", { name: side === "buy" ? T.buyButton("Unit") : T.sellButton("Unit") });
      expect(await inBoth(page, () => paint(at, "background-color")), side).toEqual({ greenUp: color[theme], redUp: other[theme] });
    }
  });

  for (const width of [320, 1280]) {
    test(`price row highlights keep market and book figures readable in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const highlight = theme === "dark" ? "rgb(31, 34, 41)" : "rgb(244, 245, 247)";
      await open(page, "marketsList&connected");
      const change = page.getByText("+2.50%", { exact: true });
      const row = page.getByRole("row").filter({ has: change });
      await change.hover();
      await expect.soft(row).toHaveCSS("background-color", highlight, { timeout: 1000 });
      expect.soft(await inBoth(page, () => paint(change, "color"))).toEqual({ greenUp: FIGURE[theme], redUp: BAD[theme] });

      await open(page, "bookRows");
      const bid = page.getByRole("button", { name: /^Use bid price 1 / });
      await bid.hover();
      await expect.soft(bid).toHaveCSS("background-color", highlight, { timeout: 1000 });
      await bid.focus();
      await page.mouse.move(0, 0);
      await expect(bid).toBeFocused();
      await expect.soft(bid).toHaveCSS("background-color", highlight, { timeout: 1000 });
      expect(await inBoth(page, () => paint(bid.locator(".mono").first(), "color"))).toEqual({
        greenUp: FIGURE[theme], redUp: BAD[theme],
      });
    });
  }

  test(`prices swap, ${theme}`, async ({ page }) => {
    await open(page, "bookRows");
    // The fixture draws the asks first, then the bids.
    const ask = page.getByRole("button", { name: /^Use ask price 1 / }).locator(".mono").first();
    const bid = page.getByRole("button", { name: /^Use bid price 1 / }).locator(".mono").first();
    expect(await inBoth(page, () => paint(ask, "color"))).toEqual({ greenUp: BAD[theme], redUp: FIGURE[theme] });
    expect(await inBoth(page, () => paint(bid, "color"))).toEqual({ greenUp: FIGURE[theme], redUp: BAD[theme] });
  });
}
