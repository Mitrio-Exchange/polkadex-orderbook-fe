import { expect, test } from "@playwright/test";

test("a signed-out trader can check both bridge routes without connecting or sending", async ({ page }) => {
  await page.goto("/wallet/bridge");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Bridge", exact: true })).toBeVisible();
  await expect(main.getByRole("status").filter({ hasText: "Sending is turned off." })).toBeVisible();
  await main.getByRole("textbox", { name: "Amount" }).fill("1");
  await expect(main.getByText(/use Add funds to trade/)).toBeVisible();
  await main.getByRole("button", { name: "Swap direction" }).click();
  await expect(main.getByText("Check your Sepolia Testnet wallet for the coins.")).toBeVisible();
  await expect(main.getByText("You receive")).toBeVisible();
  await expect(main.getByRole("button", { name: /connect|send (ETH|USDT)|bridge (ETH|USDT)|withdraw (ETH|USDT)/i })).toHaveCount(0);
});

for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100]]) {
  test(`bridge controls at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/wallet/bridge");
    const main = page.getByRole("main");
    const swap = main.getByRole("button", { name: "Swap direction" });
    await expect(swap).toBeVisible();
    await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, text);
    const coin = main.getByRole("combobox");
    const amount = main.getByRole("textbox", { name: "Amount" });
    const routes = main.getByRole("button", { name: /^To / });
    await expect(routes).toHaveCount(2);
    for (const target of [routes.first(), routes.last(), swap, coin, amount]) {
      const box = (await target.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await swap.focus();
    await page.keyboard.press("Enter");
    await expect(swap).toBeFocused();
    await expect(routes.last()).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Tab");
    await expect(coin).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(amount).toBeFocused();
    await amount.fill("1..2");
    await expect.soft(amount).toHaveAccessibleDescription(/digits.*0[.]5/i, { timeout: 500 });
    await amount.fill("0.0000001");
    await expect(amount).not.toHaveAttribute("aria-invalid", "true");
    const card = main.getByRole("status").filter({ hasText: "Sending is turned off." }).locator("..");
    const bounds = (await card.boundingBox())!;
    expect.soft(bounds.x).toBeGreaterThanOrEqual(0);
    expect.soft(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    const overflow = await card.evaluate(el => [el, ...el.querySelectorAll("div, p, button")].filter(node =>
      node.scrollWidth > node.clientWidth + 1
    ).map(node => node.textContent?.slice(0, 45)));
    expect(overflow).toEqual([]);
  });
}

test("bridge fees take nothing from the amount, both ways", async ({ page }) => {
  await page.goto("/wallet/bridge");
  const main = page.getByRole("main");
  const amount = main.getByRole("textbox", { name: "Amount" });
  await amount.fill("1");
  const fees = main.getByRole("region", { name: "Bridge fees" });
  await expect(fees).toBeVisible({ timeout: 1500 });
  const wallet = fees.getByRole("group", { name: "Paid from your wallet" });
  const deducted = fees.getByText(/Taken from the amount|Bridge fee \(/);
  const receives = fees.getByText("1 USDT", { exact: true });
  await expect(main.getByRole("combobox").getByRole("option")).toHaveText(["USDT - Tether USD"]);
  await expect(wallet).toContainText("Network fee in ETH");
  await expect(wallet).toContainText("Shown before you send");
  await expect(receives).toBeVisible();
  await expect(deducted).toHaveCount(0);
  await main.getByRole("button", { name: "Swap direction" }).press("Enter");
  await expect(wallet).not.toContainText("Network fee in ETH");
  await expect(wallet).toContainText("Network fee in ");
  await expect(receives).toBeVisible();
  await expect(deducted).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Send USDT" })).toHaveCount(0);
});

for (const theme of ["light", "dark"]) {
  test(`closed Bridge coin keeps its ticker and full name at double text on a narrow phone in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket(/^wss?:/, () => {});
    await page.goto("/wallet/bridge");
    const main = page.getByRole("main");
    const coin = main.getByRole("combobox", { name: "Coin", exact: true });
    await expect(coin).toBeVisible();
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await page.evaluate(() => document.fonts.ready);
    await coin.focus();
    await expect(coin).toBeFocused();
    await expect(coin).toHaveValue("usdt");
    await expect(coin.getByRole("option", { selected: true })).toHaveText("USDT - Tether USD");
    const view = await coin.evaluate((el: HTMLSelectElement) => {
      const option = el.selectedOptions[0].text;
      const copy = Array.from(el.closest("label")!.querySelectorAll("span")).find(node =>
        node.textContent === option && !node.contains(el) && node.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      if (!copy) {
        // Measure the native arrow, borders and padding as well as the option text.
        const probe = el.cloneNode(false) as HTMLSelectElement;
        probe.append(el.selectedOptions[0].cloneNode(true));
        Object.assign(probe.style, { position: "fixed", visibility: "hidden", width: "max-content", maxWidth: "none" });
        el.after(probe);
        const required = probe.getBoundingClientRect().width;
        probe.remove();
        return { required, available: el.getBoundingClientRect().width };
      }
      const range = document.createRange();
      range.selectNodeContents(copy);
      const label = copy.getBoundingClientRect();
      const lines = Array.from(range.getClientRects());
      const fits = lines.length > 0 && lines.every(r =>
        r.left >= Math.max(0, label.left) - 1 && r.right <= Math.min(innerWidth, label.right) + 1 &&
        r.top >= label.top - 1 && r.bottom <= label.bottom + 1);
      return { required: Math.max(...lines.map(r => r.width)), available: fits ? label.width : 0 };
    });
    expect.soft(view.required, "full selected name fits without opening the list").toBeLessThanOrEqual(view.available + 1);
    await page.keyboard.press("Tab");
    await expect(main.getByRole("textbox", { name: "Amount" })).toBeFocused();
    await expect(main.getByRole("status").filter({ hasText: "Sending is turned off." })).toBeVisible();
  });
}
