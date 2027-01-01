import { BRIDGE as B } from "../../src/copy/bridge";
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
    const coin = main.getByRole("combobox", { name: B.coin, exact: true });
    await expect(coin).toBeVisible();
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await page.evaluate(() => document.fonts.ready);
    await coin.focus();
    await expect(coin).toBeFocused();
    await expect(coin).toHaveValue("usdt");
    expect.soft((await coin.boundingBox())!.height).toBeGreaterThanOrEqual(44);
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
    await expect(main.getByRole("textbox", { name: B.amount })).toBeFocused();
    await expect(main.getByRole("status").filter({ hasText: B.preview })).toBeVisible();
  });
}

test.describe("Bridge coin identity", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`follows keyboard and touch choices at ${width}px in ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket(/^wss?:/, () => {});
        await page.goto("/wallet/bridge?coinChoices=1");
        const main = page.getByRole("main");
        const swap = main.getByRole("button", { name: B.swap });
        const coin = main.getByRole("combobox", { name: B.coin, exact: true });
        const amount = main.getByRole("textbox", { name: B.amount });
        await expect(main.getByRole("status").filter({ hasText: B.preview })).toBeVisible();
        await expect(coin).toHaveValue("weth");
        await page.evaluate(() => document.fonts.ready);
        for (const size of [100, 200, 400]) {
          await page.evaluate(scale => document.documentElement.style.setProperty("font-size", scale + "%", "important"), size);
          await swap.focus();
          await page.keyboard.press("Tab");
          await expect(coin).toBeFocused();
          expect.soft(await coin.evaluate(el => [el, el.parentElement!].some(node => {
            const style = getComputedStyle(node);
            return node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
              style.outlineStyle === "solid" && style.outlineColor === style.color &&
              style.outlineColor !== "rgba(0, 0, 0, 0)" && parseFloat(style.outlineWidth) >= 2 &&
              parseFloat(style.outlineOffset) >= 2;
          })), "visible keyboard outline").toBe(true);
          const caption = main.getByText(B.coin, { exact: true });
          expect.soft(await caption.evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + 1, r.top + 1));
          }), `Coin caption visible at ${size}%`).toBe(true);
          const check = async (id: string, name: string) => {
            await expect(coin).toHaveValue(id);
            await expect(coin).toHaveAccessibleName(B.coin);
            await expect(coin.getByRole("option", { selected: true })).toHaveText(name);
            const edges = await coin.evaluate(el => {
              if (document.activeElement !== el) return "inactive";
              const box = el.getBoundingClientRect();
              const hit = (y: number) => el.contains(document.elementFromPoint(box.x + box.width / 2, y));
              return [hit(box.top + 1), hit(box.bottom - 1)];
            });
            if (edges !== "inactive") {
              expect.soft(edges, `focused ${id} clear of navigation at ${size}%`).toEqual([true, true]);
            }
            const view = await coin.evaluate((el: HTMLSelectElement) => {
              const box = el.getBoundingClientRect();
              const visible = Array.from(el.closest("label")!.querySelectorAll("span")).find(node =>
                !node.contains(el) && node.textContent === el.selectedOptions[0].text &&
                node.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
              if (!visible) return { font: 0, target: Math.min(box.width, box.height), fits: false };
              const range = document.createRange();
              range.selectNodeContents(visible);
              const lines = Array.from(range.getClientRects());
              return {
                font: parseFloat(getComputedStyle(visible).fontSize),
                target: Math.min(box.width, box.height),
                fits: visible.getAttribute("aria-hidden") === "true" && lines.length > 0 && lines.every(r => r.width > 0 && r.left >= box.left - 1 &&
                  r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1) &&
                  box.left >= 0 && box.right <= innerWidth && visible.scrollWidth <= visible.clientWidth + 1,
              };
            });
            expect.soft(view?.font, `selected text at ${size}%`).toBeGreaterThanOrEqual(14 * size / 100);
            expect.soft(view?.target).toBeGreaterThanOrEqual(44);
            expect.soft(view?.fits, `all of ${name} inside the closed control`).toBe(true);
          };
          await coin.selectOption("weth");
          await check("weth", "ETH - Wrapped Ether");
          // Native arrow keys open the system picker on some platforms. Type ahead instead.
          await page.keyboard.press("u");
          await check("usdc", "USDC - USD Coin");
          await coin.selectOption("usdt");
          await check("usdt", "USDT - Tether USD");
          await coin.selectOption("wsteth");
          await check("wsteth", "wstETH - Wrapped Staked Ether");
          const words = await coin.evaluate(el => {
            const node = el.closest("label")!.querySelector('span[aria-hidden="true"]')!.firstChild!;
            const text = node.textContent!;
            const range = document.createRange();
            return text.split(" ").filter(word => {
              const start = text.indexOf(word);
              range.setStart(node, start);
              range.setEnd(node, start + word.length);
              return range.getClientRects().length > 1;
            });
          });
          expect.soft(words, "keep the sample coin words together").toEqual([]);
          await coin.tap();
          await page.keyboard.press("Escape");
          await expect(coin).toBeFocused();
          await coin.selectOption("weth");
          await swap.tap();
          await check("weth", "ETH - Wrapped Ether");
          await coin.focus();
          await page.keyboard.press("Tab");
          await expect(amount).toBeFocused();
          await expect(amount).toHaveValue("");
          await expect(main.getByRole("button", { name: /connect|send |withdraw /i })).toHaveCount(0);
        }
      });
    }
  }
});

test.describe("Bridge direction labels scale", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`both destinations at ${width}px in ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket(/^wss?:/, () => {});
        await page.goto("/wallet/bridge?coinChoices=1");
        const main = page.getByRole("main");
        await expect(main.getByRole("status").filter({ hasText: B.preview })).toBeVisible();
        const routes = main.getByRole("button", { name: /^To / });
        await expect(routes).toHaveCount(2);
        const inbound = routes.first();
        const outbound = routes.last();
        const swap = main.getByRole("button", { name: B.swap, exact: true });
        await page.evaluate(() => document.fonts.ready);
        for (const size of [100, 200, 400]) {
          await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
          await expect(inbound).toHaveAttribute("aria-pressed", "true");
          await expect(outbound).toHaveAttribute("aria-pressed", "false");
          for (const control of [inbound, outbound]) {
            const layout = await control.evaluate(el => {
              const r = el.getBoundingClientRect();
              const parent = el.parentElement!.getBoundingClientRect();
              return {
                font: parseFloat(getComputedStyle(el).fontSize),
                target: Math.min(r.width, r.height),
                fits: r.left >= parent.left && r.right <= parent.right && r.left >= 0 && r.right <= innerWidth &&
                  el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
                  document.documentElement.scrollWidth <= innerWidth,
              };
            });
            expect.soft(layout.font, "destination label at " + size + "%").toBeGreaterThanOrEqual(13 * size / 100);
            expect.soft(layout.target).toBeGreaterThanOrEqual(44);
            expect.soft(layout.fits).toBe(true);
          }
          const a = (await inbound.boundingBox())!;
          const b = (await outbound.boundingBox())!;
          expect.soft(a.x + a.width <= b.x || a.y + a.height <= b.y, "separate destination controls").toBe(true);
          await inbound.focus();
          await page.keyboard.press("Tab");
          await expect(outbound).toBeFocused();
          expect.soft(await outbound.evaluate(el => parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThanOrEqual(2);
          await page.keyboard.press("Enter");
          await expect(outbound).toHaveAttribute("aria-pressed", "true");
          await expect(inbound).toHaveAttribute("aria-pressed", "false");
          await swap.press("Enter");
          await expect(inbound).toHaveAttribute("aria-pressed", "true");
        }
      });
    }
  }
});

test.describe("Bridge destination changes", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`keep both network names and the draft at ${width}px in ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket(/^wss?:/, () => {});
        await page.goto("/wallet/bridge?coinChoices=1");
        const main = page.getByRole("main");
        const home = "Polkadex Testnet";
        const away = "Sepolia Testnet";
        const to = (name: string) => main.getByRole("button", { name: B.toNetwork(name), exact: true });
        const swap = main.getByRole("button", { name: B.swap, exact: true });
        const coin = main.getByRole("combobox", { name: B.coin, exact: true });
        const amount = main.getByRole("textbox", { name: B.amount });
        await expect(main.getByRole("status").filter({ hasText: B.preview })).toBeVisible();
        await coin.selectOption("usdt");
        await amount.fill("1.250001");
        await page.evaluate(() => document.fonts.ready);
        const checkRoute = async (from: string, destination: string) => {
          await expect(to(from)).toHaveAttribute("aria-pressed", "false");
          await expect(to(destination)).toHaveAttribute("aria-pressed", "true");
          const marked = await to(destination).evaluate(el => getComputedStyle(el).textDecorationLine);
          expect.soft(marked, "selected route has a cue beyond colour").toContain("underline");
          expect.soft(await to(from).evaluate(el => getComputedStyle(el).textDecorationLine)).not.toContain("underline");
          await expect(swap).toHaveAccessibleDescription(`${B.from} ${from} ${B.to} ${destination}`);
          await expect(coin).toHaveValue("usdt");
          await expect(amount).toHaveValue("1.250001");
          await expect(main.getByRole("button", { name: /connect|send |withdraw /i })).toHaveCount(0);
        };
        for (const size of [100, 200, 400]) {
          await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
          const checkFocus = async (button: typeof swap) => {
            await expect(button).toBeFocused();
            const view = await button.evaluate(el => {
              const box = el.getBoundingClientRect();
              const x = box.left + box.width / 2;
              const style = getComputedStyle(el);
              return {
                clear: [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y))),
                ring: el.matches(":focus-visible") && parseFloat(style.outlineWidth) >= 2,
              };
            });
            expect.soft(view.ring, "visible focus at " + size + "%").toBe(true);
            expect.soft(view.clear, "control clear of navigation at " + size + "%").toBe(true);
          };
          await checkRoute(away, home);
          for (const name of [home, away]) {
            for (const label of [to(name), main.getByText(name, { exact: true })]) {
              const whole = await label.evaluate(el => {
                const node = el.firstChild!;
                const range = document.createRange();
                return Array.from(node.textContent!.matchAll(/\S+/g)).every(word => {
                  range.setStart(node, word.index!);
                  range.setEnd(node, word.index! + word[0].length);
                  return new Set(Array.from(range.getClientRects(), rect => rect.top)).size === 1;
                }) && el.scrollWidth <= el.clientWidth + 1;
              });
              expect.soft(whole, name + " words at " + size + "%").toBe(true);
            }
          }
          await swap.focus();
          await page.keyboard.press("Shift+Tab");
          await checkFocus(to(away));
          await page.keyboard.press("Shift+Tab");
          await checkFocus(to(home));
          await page.keyboard.press("Tab");
          await page.keyboard.press("Tab");
          await checkFocus(swap);
          await page.keyboard.press("Space");
          await checkRoute(home, away);
          await to(home).tap();
          await checkRoute(away, home);
          await to(away).tap();
          await checkRoute(home, away);
          await swap.tap();
          await checkRoute(away, home);
        }
      });
    }
  }
});
