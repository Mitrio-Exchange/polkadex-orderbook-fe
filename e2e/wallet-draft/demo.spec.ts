import { expect, test, type Locator } from "@playwright/test";

test("practises with separate coins and checks a lost reply without a real wallet", async ({ page }) => {
  const sockets: string[] = [];
  const external: string[] = [];
  let walletRequests = 0;
  page.on("websocket", socket => sockets.push(socket.url()));
  page.on("request", request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== "127.0.0.1") {
      external.push(request.url());
    }
  });
  await page.exposeFunction("demoWalletRequested", () => { walletRequests++; });
  await page.addInitScript(() => {
    const called = () => (window as unknown as { demoWalletRequested(): void }).demoWalletRequested();
    Object.assign(window, { injectedWeb3: { fixture: { enable: called } }, ethereum: { request: called } });
    localStorage.setItem("live.fixture", "untouched");
  });
  await page.route("https://fonts.**/*", route => route.abort());
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Practice market" })).toBeVisible();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("textbox", { name: "Amount in USDT" }).fill("20");
  await button("Review").click();
  await button("Use demo wallet").click();
  await button("Buy").click();
  await page.getByText("Practice settings", { exact: true }).click();
  await page.getByLabel("Practice result").selectOption("lost");
  await page.getByRole("textbox", { name: "Amount in USDT" }).fill("12");
  await button("Review").click();
  await button("Place practice trade").click();
  await expect(page.getByRole("status")).toContainText("reply");
  await page.reload();
  await button("Check demo history").click();
  await expect(page.getByRole("status")).toContainText("6 PDEX");
  await expect(page.getByText("Demo mode", { exact: true })).toBeVisible();
  expect(walletRequests).toBe(0);
  expect(sockets).toEqual([]);
  expect(external).toEqual([]);
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ "live.fixture": "untouched" });
});

test("enters practice from Markets and completes all four money tasks on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/markets");
  await page.getByRole("link", { name: "Try demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const run = async (action: string, amount: string, transfer: boolean) => {
    await button(action).click();
    await page.getByRole("textbox", { name: /Amount in/ }).fill(amount);
    await button("Review").click();
    await expect(page.getByText("Demo mode", { exact: true })).toBeVisible();
    await button(transfer ? "Use demo wallet" : "Place practice trade").click();
  };
  await run("Add funds", "20", true);
  await run("Buy", "12", false);
  await run("Sell", "2", false);
  await run("Send to wallet", "1", true);
  await expect(page.getByRole("row", { name: /^PDEX/ }).getByRole("cell")).toHaveText(["3", "0", "21", "24"]);
  await expect(page.getByRole("row", { name: /^USDT/ }).getByRole("cell")).toHaveText(["12", "0", "80", "92"]);
  await page.getByRole("link", { name: "Leave demo" }).click();
  await expect(page.getByRole("heading", { name: "Markets", exact: true })).toBeVisible();
});

for (const theme of ["dark", "light"]) {
  for (const width of [320, 1280]) {
    test(`public link focus and practice label in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      const open = async (path: string) => {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      };
      const check = async (link: Locator) => {
        await expect(link).toBeFocused();
        const style = await link.evaluate(el => {
          const css = getComputedStyle(el);
          return [css.color, css.textDecorationLine, css.outlineWidth, css.outlineColor];
        });
        const ink = theme === "dark" ? "rgb(255, 255, 255)" : "rgb(13, 13, 16)";
        expect.soft(style).toEqual([ink, "underline", "2px", ink]);
      };

      await open("/");
      const market = page.getByRole("combobox", { name: "Market" });
      await market.focus();
      await market.press("u");
      await expect(market).toHaveValue("native-local:7");
      await page.keyboard.press("Tab");
      await check(page.getByRole("link", { name: "Buy Unit" }));
      const terms = page.locator('footer a[href="/terms"]');
      await terms.focus();
      await check(terms);

      await open("/terms");
      const article = page.getByRole("article");
      await expect(article).toBeVisible();
      await page.keyboard.press("Tab");
      for (const link of await article.getByRole("link").all()) {
        await link.focus();
        await check(link);
      }
      await article.locator('a[href="/help"]').press("Enter");
      await expect(page.getByRole("searchbox")).toBeVisible();

      await open("/demo");
      const label = page.getByText("Demo mode", { exact: true });
      await expect(label).toBeVisible();
      const tint = await label.evaluate(el => {
        const style = getComputedStyle(el);
        const expected = document.createElement("span");
        expected.style.backgroundColor = "color-mix(in srgb, var(--info) 15%, transparent)";
        el.append(expected);
        const matches = style.backgroundColor === getComputedStyle(expected).backgroundColor;
        expected.remove();
        return matches && style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.color === getComputedStyle(document.body).color;
      });
      expect.soft(tint).toBe(true);
      await page.keyboard.press("Tab");
      await check(page.getByRole("link", { name: "Leave demo" }));
    });
  }
}


async function checkPracticeFunds(funds: Locator, size: number) {
  await expect(funds).toBeVisible();
  await expect(funds.getByRole("rowheader")).toHaveText(["PDEX", "USDT"]);
  await expect(funds.getByRole("columnheader")).toHaveCount(5);
  await expect(funds.getByRole("cell")).toHaveCount(8);
  const result = await funds.evaluate(table => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return el.checkVisibility({ checkOpacity: true }) && r.width > 1 && r.height > 1 &&
        r.left >= -1 && r.right <= innerWidth + 1;
    };
    const headers = Array.from(table.querySelectorAll("thead th")).slice(1);
    const caption = table.querySelector("caption")!;
    const cells = Array.from(table.querySelectorAll("td"));
    const range = document.createRange();
    const problems = [];
    const measure = document.createElement("canvas").getContext("2d")!;
    for (const match of caption.textContent!.matchAll(/\S+/g)) {
      range.setStart(caption.firstChild!, match.index!);
      range.setEnd(caption.firstChild!, match.index! + match[0].length);
      if (range.getClientRects().length !== 1) problems.push("split " + match[0]);
    }
    for (const [i, cell] of cells.entries()) {
      const column = headers[i % 4];
      const label = cell.querySelector("[data-label]");
      range.selectNodeContents(cell.lastChild!);
      const amount = range.getBoundingClientRect();
      if (!visible(cell) || range.getClientRects().length !== 1 || !amount.width) problems.push("amount " + i);
      if (label && visible(label)) {
        const rect = label.getBoundingClientRect();
        if (getComputedStyle(label, "::before").content !== JSON.stringify(column.textContent)) problems.push("label " + i);
        if (rect.right > amount.left + 1 && rect.bottom > amount.top + 1) problems.push("overlap " + i);
        // Inherited tabular figures can leave the computed font shorthand empty.
        const style = getComputedStyle(label, "::before");
        measure.font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
        for (const word of column.textContent!.split(" ")) {
          if (measure.measureText(word).width > rect.width + 1) problems.push("split " + word);
        }
      } else {
        const head = column.getBoundingClientRect();
        if (!visible(column) || head.left > amount.left + 1 || head.right < amount.right - 1) problems.push("heading " + i);
      }
    }
    const banner = document.querySelector("header")!;
    const leave = banner.querySelector("a")!;
    const pageFits = document.documentElement.scrollWidth <= innerWidth + 1;
    return { pageFits, exit: visible(leave), problems, caption: visible(caption), overflow: table.parentElement!.scrollWidth - table.parentElement!.clientWidth,
      amountSize: parseFloat(getComputedStyle(cells[0]).fontSize) };
  });
  expect.soft(result.problems, `readable pairs at ${size}%`).toEqual([]);
  expect.soft(result.pageFits, `no horizontal page scroll at ${size}%`).toBe(true);
  expect.soft(result.exit, `exit visible at ${size}%`).toBe(true);
  expect.soft(result.caption).toBe(true);
  expect.soft(result.overflow).toBeLessThanOrEqual(1);
  expect.soft(result.amountSize).toBeGreaterThanOrEqual(14 * size / 100);
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`Practice balance layout in ${theme} at ${width}px with waiting funds`, async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.goto("/demo");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const funds = page.getByRole("table", { name: "Your practice funds" });
      const balance = (coin: string) => funds.getByRole("row", { name: new RegExp("^" + coin) });
      await expect(funds.getByRole("columnheader")).toHaveText([
        "Coin", "Ready to trade", "In waiting trades", "In your wallet", "Total",
      ]);
      await expect(balance("USDT").getByRole("cell")).toHaveText(["0", "0", "100", "100"]);
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      await page.evaluate(() => document.fonts.ready);
      for (const size of [400, 200, 100]) {
        await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
        await checkPracticeFunds(funds, size);
      }
      const amount = page.getByRole("textbox", { name: "Amount in USDT" });
      await amount.fill("99.99");
      await button("Review").click();
      await button("Use demo wallet").click();
      await button("Buy").click();
      await page.getByText("Practice settings", { exact: true }).click();
      await page.getByLabel("Practice result").selectOption("wait");
      await amount.fill("12.34");
      await button("Review").click();
      await button("Place practice trade").click();
      await expect(balance("PDEX").getByRole("cell")).toHaveText(["0", "0", "20", "20"]);
      await expect(balance("USDT").getByRole("cell")).toHaveText(["87.65", "12.34", "0.01", "100"]);
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
        await checkPracticeFunds(funds, size);
        const geometry = await funds.evaluate(table => {
          const card = table.parentElement!;
          const cells = Array.from(table.querySelectorAll("caption, tbody th, td"));
          return {
            overflow: card.scrollWidth - card.clientWidth,
            hidden: cells.filter(cell => {
              const r = cell.getBoundingClientRect();
              return !cell.checkVisibility({ checkOpacity: true }) || r.width === 0 || r.left < -1 ||
                r.right > innerWidth + 1 || cell.scrollWidth > cell.clientWidth + 1 ||
                cell.scrollHeight > cell.clientHeight + 1;
            }).map(cell => cell.textContent),
          };
        });
        expect.soft(geometry.overflow, `no sideways balance scroll at ${size}%`).toBeLessThanOrEqual(1);
        expect.soft(geometry.hidden, `all coins and amounts fit at ${size}%`).toEqual([]);
      }
    });
  }
}

test.describe("Demo rejected preview", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const [width, height] of [[320, 568], [375, 568], [375, 400], [568, 375], [768, 800], [1280, 800]]) {
      test(`guidance and retry in ${theme} at ${width}px by ${height}px`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.goto("/demo");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const button = (name: string) => page.getByRole("button", { name, exact: true });
        const amount = page.getByRole("textbox", { name: "Amount in USDT" });
        const alert = page.getByRole("alert");
        const cells = page.getByRole("row", { name: /^USDT/ }).getByRole("cell");
        const history = () => page.evaluate(() => sessionStorage.getItem("orderbook.demo.v1"));
        await button("Buy").click();
        await amount.fill("12.34");
        await page.evaluate(() => document.fonts.ready);
        for (const size of [100, 200, 400]) {
          await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
          await amount.focus();
          await page.keyboard.press("Tab");
          await page.keyboard.press("Tab");
          await expect(button("Review")).toBeFocused();
          for (const input of ["keyboard", "touch"]) {
            if (input === "keyboard") await page.keyboard.press("Enter");
            else await button("Review").tap();
            await expect(alert).toHaveText("You need more coins on the exchange. Add funds or try a smaller amount.");
            const label = `${input} at ${size}%`;
            const visible = await alert.evaluate(el => {
              const r = el.getBoundingClientRect();
              const top = document.querySelector("header")!.getBoundingClientRect().bottom;
              const line = parseFloat(getComputedStyle(el).lineHeight);
              const hit = (y: number) => el.contains(document.elementFromPoint(r.left + r.width / 2, y));
              return {
                focus: document.activeElement === el,
                start: r.top >= top && r.top + line <= innerHeight && hit(r.top + 2),
                fits: r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1,
                end: r.height > innerHeight - top || (r.bottom <= innerHeight && hit(r.bottom - 2)),
              };
            });
            expect.soft(visible, label).toEqual({ focus: true, start: true, fits: true, end: true });
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            expect.soft(await alert.evaluate(el => {
              const r = el.getBoundingClientRect();
              return el.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 2));
            }), label + " can read the last line").toBe(true);
            await expect(button("Buy")).toHaveAttribute("aria-pressed", "true");
            await expect(amount).toHaveValue("12.34");
            await expect(button("Place practice trade")).toHaveCount(0);
            await expect(cells).toHaveText(["0", "0", "100", "100"]);
            expect(await history()).toBeNull();
          }
          await amount.fill("12");
          await expect(alert).toHaveCount(0);
          await amount.fill("12.34");
        }
        await button("Review").press("Enter");
        await expect(alert).toBeVisible();
        await button("Add funds").tap();
        await expect(alert).toHaveCount(0);
        await expect(amount).toHaveValue("");
        await amount.fill("20");
        await button("Review").tap();
        await button("Use demo wallet").tap();
        await expect(cells).toHaveText(["20", "0", "80", "100"]);
        await button("Buy").tap();
        await amount.fill("12.34");
        await button("Review").press("Enter");
        await expect(page.getByRole("heading", { name: "Check the amounts" })).toBeFocused();
        await expect(alert).toHaveCount(0);
        expect(JSON.parse((await history())!)).toEqual([{ action: "add", coin: "USDT", amount: "20", outcome: "fill" }]);
      });
    }
  }
});

test.describe("Demo task choices", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`keyboard and touch in ${theme} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
        await page.route("https://**/*", route => route.abort());
        await page.routeWebSocket("wss://**/*", socket => socket.close());
        await page.goto("/demo");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const group = page.getByRole("group", { name: "Choose an action" });
        const names = ["Add funds", "Buy", "Sell", "Send to wallet"];
        await expect(group.getByRole("button")).toHaveText(names);
        await page.evaluate(() => document.fonts.ready);
        const button = (name: string) => page.getByRole("button", { name, exact: true });
        for (const size of [100, 200, 400]) {
          await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
          await page.getByRole("link", { name: "Leave demo" }).focus();
          for (const name of names) {
            const task = button(name);
            await page.keyboard.press("Tab");
            await expect(task).toBeFocused();
            await page.keyboard.press("Space");
            await expect(group.getByRole("button", { pressed: true })).toHaveText(name);
            const layout = await task.evaluate(el => {
              const style = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              const hit = (y: number) => el.contains(document.elementFromPoint(r.left + r.width / 2, y));
              const range = document.createRange();
              const words = Array.from(el.textContent!.matchAll(/\S+/g)).map(match => {
                range.setStart(el.firstChild!, match.index!);
                range.setEnd(el.firstChild!, match.index! + match[0].length);
                return range.getClientRects().length;
              });
              return { font: parseFloat(style.fontSize), target: Math.min(r.width, r.height),
                fits: r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                  el.scrollHeight <= el.clientHeight + 1,
                focus: hit(r.top + 2) && hit(r.bottom - 2) && parseFloat(style.outlineWidth) >= 2,
                underline: style.textDecorationLine, words };
            });
            expect.soft(layout.font, `${name} at ${size}%`).toBeGreaterThanOrEqual(13 * size / 100);
            expect.soft(layout.target).toBeGreaterThanOrEqual(44);
            expect.soft(layout.fits).toBe(true);
            expect.soft(layout.focus, `visible ${name} focus at ${size}%`).toBe(true);
            expect.soft(layout.underline).toBe("underline");
            expect.soft(layout.words).toEqual(name.split(" ").map(() => 1));
          }
          await button("Add funds").tap();
          await expect(button("Add funds")).toHaveAttribute("aria-pressed", "true");
          const amount = page.getByRole("textbox", { name: "Amount in USDT" });
          await amount.fill("20");
          await button("Review").press("Enter");
          await expect(page.getByRole("heading", { name: "Check the amounts" })).toBeFocused();
          await button("Back").press("Enter");
          await expect(amount).toBeFocused();
          await expect(amount).toHaveValue("20");
          await expect(button("Add funds")).toHaveAttribute("aria-pressed", "true");
          expect(await page.evaluate(() => sessionStorage.getItem("orderbook.demo.v1"))).toBeNull();
        }
      });
    }
  }
});

for (const width of [320, 768, 1280]) {
  test(`Demo task choices in reverse at ${width}px without touch emulation`, async ({ page }) => {
    await page.setViewportSize({ width, height: 568 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("/demo");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const amount = page.getByRole("textbox", { name: "Amount in USDT" });
    await expect(amount).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const size of [100, 200, 400]) {
      await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
      await amount.fill("12.34");
      await button("Review").press("Enter");
      await expect(page.getByRole("heading", { name: "Check the amounts" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(button("Use demo wallet")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(button("Back")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(amount).toBeFocused();
      await expect(amount).toHaveValue("12.34");
      await page.keyboard.press("Shift+Tab");
      await expect(page.getByRole("combobox", { name: "Coin" })).toBeFocused();
      for (const name of ["Send to wallet", "Sell", "Buy", "Add funds"]) {
        await page.keyboard.press("Shift+Tab");
        const task = button(name);
        await expect(task).toBeFocused();
        const geometry = await task.evaluate(el => {
          const r = el.getBoundingClientRect();
          const header = document.querySelector("header")!.getBoundingClientRect();
          return { height: r.height, above: r.top - header.bottom, below: innerHeight - r.bottom };
        });
        expect.soft(geometry.height, name).toBeGreaterThanOrEqual(44);
        expect.soft(geometry.above, `${name} clear of banner at ${size}%`).toBeGreaterThanOrEqual(4);
        expect.soft(geometry.below, `${name} focus ring at ${size}%`).toBeGreaterThanOrEqual(4);
      }
      await page.keyboard.press("Enter");
      await expect(amount).toHaveValue("12.34");
      await expect(button("Add funds")).toHaveAttribute("aria-pressed", "true");
    }
  });
}

for (const theme of ["light", "dark"]) {
  test(`Demo task choices keep review and cancellation readable on a short phone in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("/demo");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const amount = page.getByRole("textbox", { name: "Amount in USDT" });
    await expect(amount).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const check = async (control: Locator, name: string) => {
      await expect(control).toBeFocused();
      const layout = await control.evaluate(el => {
        const r = el.getBoundingClientRect();
        const header = document.querySelector("header")!.getBoundingClientRect();
        const range = document.createRange();
        const split = [];
        for (const m of el.textContent!.matchAll(/\S+/g)) {
          range.setStart(el.firstChild!, m.index!);
          range.setEnd(el.firstChild!, m.index! + m[0].length);
          if (range.getClientRects().length > 1) split.push(m[0]);
        }
        return { split, fits: r.top >= header.bottom + 4 && r.bottom <= innerHeight - 4 &&
          r.left >= 4 && r.right <= innerWidth - 4 && el.scrollWidth <= el.clientWidth + 1 };
      });
      expect.soft(layout.split, name).toEqual([]);
      expect.soft(layout.fits, name).toBe(true);
    };
    for (const transfer of [true, false]) {
      const task = transfer ? "Add funds" : "Buy";
      const confirm = transfer ? "Use demo wallet" : "Place practice trade";
      await button(task).press("Enter");
      await amount.fill("12.34");
      for (const size of [200, 400]) {
        await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
        await amount.focus();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Tab");
        await check(button("Review"), "Review");
        await page.keyboard.press("Enter");
        await check(page.getByRole("heading", { name: "Check the amounts" }), "review heading");
        await page.keyboard.press("Tab");
        await check(button(confirm), confirm);
        await page.keyboard.press("Tab");
        await check(button("Back"), "Back");
        await page.keyboard.press("Enter");
        await check(amount, "amount after Back");
        await expect(amount).toHaveValue("12.34");
        await expect(button(task)).toHaveAttribute("aria-pressed", "true");
      }
      if (transfer) {
        await button("Review").press("Enter");
        await button(confirm).press("Enter");
        await expect(page.getByRole("status")).toContainText("12.34 USDT");
      }
    }
    await expect(page.getByRole("row", { name: /^USDT/ }).getByRole("cell")).toHaveText(["12.34", "0", "87.66", "100"]);
  });
}
