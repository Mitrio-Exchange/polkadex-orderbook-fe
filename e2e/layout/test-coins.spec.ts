import { expect, test, type Locator } from "@playwright/test";
import { FAUCET } from "../../src/copy/faucet";

test.use({ reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100]]) {
  test(`test coins keyboard and destination at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const calls: string[] = [];
    await page.route("**/faucet-api/**", async route => {
      const path = new URL(route.request().url()).pathname;
      calls.push(path);
      await route.fulfill({ json: path.endsWith("/register")
        ? { success: true, created: true, address: route.request().postDataJSON().address }
        : { success: true, amount: "7", asset: "USDC" } });
    });
    await page.goto(`/e2e/layout/index.html?testCoins&text=${text}`);
    const main = page.getByRole("main");
    const network = main.getByRole("combobox").first();
    const coin = main.getByRole("combobox").last();
    const address = main.getByRole("textbox");
    const action = main.getByRole("button");
    await page.evaluate(() => {
      const scroll = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (options) {
        if (typeof options === "object" && options?.behavior === "smooth") this.setAttribute("data-animated", "yes");
        scroll.call(this, options);
      };
    });
    await action.focus();
    await page.keyboard.press("Enter");
    await expect(coin).toBeFocused();
    await coin.selectOption("USDC");
    await action.press("Enter");
    await expect(address).toBeFocused();
    await expect.soft(main.locator("[data-animated]")).toHaveCount(0, { timeout: 400 });
    await address.fill("0x" + "a".repeat(40));
    await expect.soft(address).toHaveAccessibleDescription(/Sepolia/i, { timeout: 500 });
    await expect(action).toBeDisabled();
    expect(calls).toHaveLength(0);
    await address.fill("esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5");
    await page.keyboard.press("Tab");
    await expect(action).toBeFocused();
    await page.keyboard.press("Enter");
    const next = main.getByRole("link", { name: FAUCET.addToTrade });
    await expect(next).toBeVisible();
    await expect.soft(action).toBeFocused({ timeout: 500 });
    await page.keyboard.press("Tab");
    await expect.soft(next).toBeFocused({ timeout: 500 });
    expect(calls).toEqual(["/faucet-api/api/register", "/faucet-api/api/drip"]);
    for (const control of [network, coin, address, action, next]) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(width + 1);
    }
    expect.soft(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}

test("Sepolia success actions remain reachable with large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/faucet-api/**", route => route.fulfill({ json: {
    success: true, token: "USDC", amount: "1", explorerUrl: "https://example.org/transfer",
  } }));
  await page.goto("/e2e/layout/index.html?testCoins&text=200");
  const main = page.getByRole("main");
  await main.getByRole("combobox").first().selectOption("sepolia");
  await main.getByRole("combobox").last().selectOption("USDC");
  await main.getByRole("textbox").fill("0x" + "a".repeat(40));
  await main.getByRole("button").press("Enter");
  await expect(main.getByRole("status")).toContainText("1 USDC");
  const links = main.getByRole("link");
  await expect(links).toHaveCount(2);
  for (const action of await links.all()) {
    await page.keyboard.press("Tab");
    await expect(action).toBeFocused();
    const box = (await action.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(321);
  }
  expect.soft(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

for (const same of [true, false]) {
  test(`local faucet recipient matches the requested account: ${same}`, async ({ page }) => {
    const address = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
    const recipient = same ? "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY"
      : "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
    await page.route("**/faucet-api/**", route => route.fulfill({ json:
      route.request().url().endsWith("/register") ? { success: true, address }
        : { success: true, address: recipient, asset: "USDC", amount: "7" },
    }));
    await page.goto("/e2e/layout/index.html?testCoins");
    const main = page.getByRole("main");
    await main.getByRole("combobox").last().selectOption("USDC");
    await main.getByRole("textbox").fill(address);
    await main.getByRole("button").click();
    const next = main.getByRole("link", { name: FAUCET.addToTrade });
    if (same) await expect(next).toBeVisible();
    else {
      await expect(main.getByRole("alert")).toHaveText(FAUCET.unknown);
      await expect(next).toHaveCount(0);
    }
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 200], [320, 400], [1280, 100], [1280, 200]]) {
    test(`Test coins closed selections in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      let requests = 0;
      await page.route("**/faucet-api/**", route => {
        requests++;
        return route.abort();
      });
      await page.goto(`/e2e/layout/index.html?testCoins&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      const network = main.getByRole("combobox", { name: FAUCET.network });
      const coin = main.getByRole("combobox", { name: FAUCET.coin });
      await expect(coin).toHaveValue("");
      await page.evaluate(() => document.fonts.ready);
      for (const [chain, asset] of [["sepolia", "USDC"], ["polkadex", "WSTETH"]]) {
        await network.selectOption(chain);
        await expect(coin).toHaveValue("");
        await coin.selectOption(asset);
        await coin.press("Tab");
        for (const field of [network, coin]) {
          // Native options remain in the accessibility tree even when the
          // field is transparent. Check the painted value at every width.
          const { label, size } = await field.evaluate((el: HTMLSelectElement) => ({
            label: el.selectedOptions[0].label, size: parseFloat(getComputedStyle(el).fontSize),
          }));
          const full = main.getByText(label, { exact: true }).and(main.locator(":not(option)"));
          await expect.soft(full, label + " readable with the menu closed").toBeVisible({ timeout: 500 });
          if (await full.isVisible()) {
            expect(await full.evaluate(el => el.checkVisibility({ checkOpacity: true }))).toBe(true);
            expect(await full.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(size);
            expect(await full.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
          }
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(requests).toBe(0);
      }
    });
  }
}

test.describe("Test coins native selection", () => {
  test.use({ hasTouch: true });
  for (const theme of ["dark", "light"]) {
    for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100], [1280, 200]]) {
      test(`Test coins touch and keyboard in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        let requests = 0;
        await page.route("**/faucet-api/**", route => {
          requests++;
          return route.abort();
        });
        await page.goto(`/e2e/layout/index.html?testCoins&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        const network = main.getByRole("combobox", { name: FAUCET.network, exact: true });
        const coin = main.getByRole("combobox", { name: FAUCET.coin, exact: true });
        await page.evaluate(() => document.fonts.ready);
        const check = async (field: typeof coin) => {
          const label = await field.locator("option:checked").innerText();
          const shown = field.locator("..").getByText(label, { exact: true }).and(main.locator("span"));
          await expect(shown).toBeVisible({ timeout: 1000 });
          await expect(shown).toHaveAttribute("aria-hidden", "true");
          const box = (await field.boundingBox())!;
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
          const lines = await shown.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return Array.from(range.getClientRects(), rect => rect.toJSON());
          });
          expect(lines.length).toBeGreaterThan(0);
          for (const line of lines) {
            expect(line.left).toBeGreaterThanOrEqual(box.x - 1);
            expect(line.right).toBeLessThanOrEqual(box.x + box.width + 1);
            expect(line.top).toBeGreaterThanOrEqual(box.y - 1);
            expect(line.bottom).toBeLessThanOrEqual(box.y + box.height + 1);
          }
          expect(await shown.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >=
            parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.875)).toBe(true);
        };
        await check(network);
        await check(coin);
        await network.tap();
        await page.keyboard.press("Escape");
        await expect(network).toBeFocused();
        await network.press("s");
        await expect(network).toHaveValue("sepolia");
        await expect(network.locator("..")).toHaveCSS("outline-width", "2px");
        await page.keyboard.press("Tab");
        await expect(coin).toBeFocused();
        await coin.tap();
        await page.keyboard.press("Escape");
        await coin.press("u");
        await expect(coin).toHaveValue("USDC");
        await expect(coin.locator("..")).toHaveCSS("outline-width", "2px");
        await check(network);
        await check(coin);
        await coin.selectOption("WSTETH");
        await check(coin);
        await network.selectOption("polkadex");
        await expect(coin).toHaveValue("");
        await check(network);
        await check(coin);
        await expect(main.getByRole("button", { name: FAUCET.chooseCoin })).toBeEnabled();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(requests).toBe(0);
      });
    }
  }
});

for (const theme of ["dark", "light"]) {
  test(`Test coins selection stability and whole symbols in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/faucet-api/**", async route => {
      await pending;
      await route.fulfill({ status: 400, json: { success: false } });
    });
    await page.goto("/e2e/layout/index.html?testCoins&text=400");
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    const main = page.getByRole("main");
    const network = main.getByRole("combobox", { name: FAUCET.network });
    const coin = main.getByRole("combobox", { name: FAUCET.coin });
    await coin.selectOption("WSTETH");
    await page.evaluate(() => document.fonts.ready);
    const checkWords = async (field: typeof coin) => {
      const label = await field.locator("option:checked").innerText();
      const value = field.locator("..").getByText(label, { exact: true }).and(main.locator("span"));
      const split = await value.evaluate(el => {
        const range = document.createRange();
        return Array.from(el.textContent!.matchAll(/\S+/g)).filter(match => {
          range.setStart(el.firstChild!, match.index);
          range.setEnd(el.firstChild!, match.index + match[0].length);
          return range.getClientRects().length > 1;
        }).map(match => match[0]);
      });
      expect.soft(split, label).toEqual([]);
    };
    await checkWords(network);
    await checkWords(coin);
    await network.selectOption("sepolia");
    await checkWords(network);
    await page.evaluate(() => document.documentElement.style.fontSize = "200%");
    await coin.selectOption("USDC");
    await main.getByRole("textbox").fill("0x" + "c".repeat(40));
    const bounds = () => main.getByRole("combobox").evaluateAll(fields =>
      fields.map(el => [el.clientWidth, el.clientHeight]));
    const before = await bounds();
    await main.getByRole("button").press("Enter");
    try {
      await expect(network).toBeDisabled();
      await expect(coin).toBeDisabled();
      expect.soft(await bounds(), "request lock keeps both selections in place").toEqual(before);
    } finally {
      release();
    }
    await expect(main.getByRole("alert")).toBeVisible();
    await expect(coin).toBeEnabled();
    expect(await bounds()).toEqual(before);
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100], [1280, 200]]) {
    test(`Test coins destination review in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      let requests = 0;
      await page.route("**/faucet-api/**", route => {
        requests++;
        return route.abort();
      });
      await page.goto(`/e2e/layout/index.html?testCoins&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      const network = main.getByRole("combobox", { name: FAUCET.network });
      const coin = main.getByRole("combobox", { name: FAUCET.coin });
      const address = main.getByRole("textbox");
      const action = main.getByRole("button");
      await page.evaluate(() => document.fonts.ready);
      for (const chain of ["sepolia", "polkadex"]) {
        await network.selectOption(chain);
        await coin.selectOption("USDC");
        // Synthetic EVM address and 32-byte key. Keep values out of diagnostics.
        const destination = "0x" + "Ab12".repeat(chain === "sepolia" ? 9 : 15) + "eF90";
        await address.fill(destination);
        await address.press("Tab");
        await expect(action).toBeFocused();
        await expect(action).toBeEnabled();
        const readable = await address.evaluate((input: HTMLInputElement, expected) => {
          if (input.value !== expected) return false;
          if (input.scrollWidth <= input.clientWidth + 1 && input.scrollHeight <= input.clientHeight + 1) return true;
          // Check the rendered lines of the complete current value, including both ends.
          return Array.from(input.closest("main")!.querySelectorAll("*")).some(el => {
            if (el.textContent !== expected || !el.checkVisibility({ checkOpacity: true })) return false;
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = Array.from(range.getClientRects());
            const box = el.getBoundingClientRect();
            return lines.length > 0 && lines.every(line =>
              line.left >= Math.max(0, box.left) - 1 && line.right <= Math.min(innerWidth, box.right) + 1 &&
              line.top >= box.top - 1 && line.bottom <= box.bottom + 1);
          });
        }, destination);
        expect.soft(readable, chain + " destination fully readable before request").toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(requests).toBe(0);
      }
    });
  }
}

test.describe("Test coins destination touch", () => {
  test.use({ hasTouch: true });
  for (const theme of ["dark", "light"]) {
    test(`Test coins destination touch and resize in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      const wallet = "5" + "A".repeat(47);
      const first = "0x" + "aB13".repeat(10);
      const second = "0x" + "07Bc".repeat(10);
      let logged = false;
      let requests = 0;
      page.on("console", message => {
        if ([wallet, first, second].some(value => message.text().includes(value))) logged = true;
      });
      await page.route("**/faucet-api/**", route => {
        requests++;
        return route.abort();
      });
      await page.goto("/e2e/layout/index.html?testCoins&addFunds&text=200");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      const network = main.getByRole("combobox", { name: FAUCET.network });
      const coin = main.getByRole("combobox", { name: FAUCET.coin });
      const address = main.getByRole("textbox");
      const review = main.locator("[data-full-address]");
      const check = async (expected: string) => {
        await expect.poll(() => review.evaluateAll((nodes, value) =>
          nodes.length === 1 && nodes[0].textContent === value &&
          nodes[0].checkVisibility({ checkOpacity: true }) &&
          nodes[0].scrollWidth <= nodes[0].clientWidth + 1, expected), { timeout: 1200 }).toBe(true);
      };
      await page.evaluate(() => document.fonts.ready);
      await check(wallet);
      await expect(address).toHaveAccessibleDescription(FAUCET.walletHint);
      await network.selectOption("sepolia");
      await expect(review).toHaveCount(0);
      await coin.selectOption("USDC");
      await address.tap();
      await address.fill(first);
      await check(first);
      await address.fill(second);
      await check(second);
      await expect(address).toBeFocused();
      await expect.soft(address).toHaveCSS("outline-style", "solid", { timeout: 600 });
      await expect(address).toHaveCSS("text-overflow", "clip");
      await page.keyboard.press("Tab");
      await expect.soft(address).toHaveCSS("text-overflow", "ellipsis", { timeout: 600 });
      const request = main.getByRole("button", { name: FAUCET.request });
      await expect(request).toBeFocused();
      await check(second);
      const focusedInView = async () => {
        await expect(request).toBeFocused();
        await expect.soft(request).toBeInViewport({ ratio: 0.99, timeout: 1000 });
      };
      await focusedInView();
      await page.evaluate(() => document.documentElement.style.fontSize = "400%");
      await check(second);
      await focusedInView();
      await page.evaluate(() => document.documentElement.style.fontSize = "100%");
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect.poll(() => address.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await expect(review).toHaveCount(0);
      await focusedInView();
      await page.evaluate(() => document.documentElement.style.fontSize = "200%");
      // The desktop card grows with the text until the viewport caps it.
      await expect.poll(() => address.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await expect(review).toHaveCount(0);
      await page.evaluate(() => document.documentElement.style.fontSize = "400%");
      await expect.poll(() => address.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
      await check(second);
      await expect(request).toBeFocused();
      await focusedInView();
      await address.tap();
      await address.fill("");
      await expect(review).toHaveCount(0);
      await network.selectOption("polkadex");
      await check(wallet);
      expect(requests).toBe(0);
      expect(logged).toBe(false);
    });
  }
});

test("Test coins destination focus clears sticky navigation on Tab and zoom", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/e2e/layout/index.html?testCoins&text=200");
  const main = page.getByRole("main");
  // Reserve AppShell's maximum phone bar, as in advanced-waiting.spec.ts.
  await main.evaluate(el => {
    const bar = document.createElement("nav");
    bar.className = "md:hidden";
    bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
    el.after(bar);
  });
  await page.evaluate(() => document.fonts.ready);
  await main.getByRole("combobox", { name: FAUCET.network }).selectOption("sepolia");
  await main.getByRole("combobox", { name: FAUCET.coin }).selectOption("USDC");
  const address = main.getByRole("textbox");
  const action = main.getByRole("button");
  const clear = async (field: typeof action) => {
    await expect(field).toBeFocused();
    await expect.soft.poll(() => field.evaluate(el => {
      const box = el.getBoundingClientRect();
      const x = box.left + box.width / 2;
      return [box.top - 4, box.top + box.height / 2, box.bottom + 4].every(y =>
        y >= 0 && y < innerHeight && !document.elementFromPoint(x, y)?.closest("nav, header"));
    }), { timeout: 900 }).toBe(true);
  };
  await address.fill("0x" + "aB13".repeat(10));
  for (const size of [200, 400, 100]) {
    await page.evaluate(text => document.documentElement.style.fontSize = text + "%", size);
    await page.keyboard.press("Tab");
    await clear(action);
    await page.evaluate(text => document.documentElement.style.fontSize = text + "%", size === 400 ? 200 : 400);
    await clear(action);
    // Chromium hit testing rounds fractional coordinates at the sticky edge.
    const bar = page.locator("main + nav");
    const gap = (await bar.boundingBox())!.y - (await action.evaluate(el => el.getBoundingClientRect().bottom));
    expect.soft(Math.floor(gap), "four pixels of focus and a clear pixel before navigation").toBeGreaterThanOrEqual(5);
    await page.keyboard.press("Shift+Tab");
    await clear(address);
  }
});

function phraseVisible(result: Locator, cue: string) {
  return result.evaluate((el, phrase) => {
    const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      const start = node.textContent!.indexOf(phrase);
      if (start === -1) continue;
      range.setStart(node, start);
      range.setEnd(node, start + phrase.length);
      const boxes = Array.from(range.getClientRects()).filter(rect => rect.width > 0);
      return boxes.length > 0 && boxes.every(box => box.top >= 0 && box.bottom <= innerHeight &&
        box.left >= 0 && box.right <= innerWidth &&
        el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)));
    }
    return false;
  }, cue);
}

for (const theme of ["light", "dark"]) {
  for (const success of [false, true]) {
    test(`Test coins request outcome stays visible after ${success ? "success" : "refusal"} in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      let requests = 0;
      await page.route("**/faucet-api/**", route => {
        requests++;
        return route.fulfill(success
          ? { json: { success: true, token: "USDC", amount: "1" } }
          : { status: 400, json: { success: false } });
      });
      await page.goto("/e2e/layout/index.html?testCoins&text=200");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("combobox", { name: FAUCET.network }).selectOption("sepolia");
      await main.getByRole("combobox", { name: FAUCET.coin }).selectOption("USDC");
      const address = main.getByRole("textbox");
      const action = main.getByRole("button", { name: FAUCET.request });
      await page.evaluate(() => document.fonts.ready);
      await address.fill("0x" + "aB13".repeat(10));
      await address.press("Tab");
      await expect(action).toBeFocused();
      await page.keyboard.press("Enter");
      const result = main.getByRole(success ? "status" : "alert");
      await expect(result).toContainText(success ? "1 USDC" : FAUCET.refused);
      await expect(action).toBeFocused();
      // No scroll or extra key press should be needed to learn the outcome.
      const cue = success ? FAUCET.sent("Sepolia") : FAUCET.refused.split(".")[0];
      await expect.soft.poll(() => phraseVisible(result, cue), { message: "the persistent result is readable from the request button", timeout: 900 }).toBe(true);
      expect(requests).toBe(1);
    });
  }
}

test.describe("Test coins request outcome with navigation", () => {
  test.use({ hasTouch: true });
  for (const theme of ["dark", "light"]) {
    for (const [width, text] of [[320, 100], [320, 200], [320, 400], [768, 400], [1280, 100], [1280, 200], [1280, 400]]) {
      test(`touch in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        let requests = 0;
        const replies = [400, 503, 200, 400, 400, 503, 200, 400];
        await page.route("**/faucet-api/**", route => {
          const status = replies[requests++];
          return route.fulfill({ status, json: status === 200
            ? { success: true, token: "USDC", amount: "1" } : { success: false } });
        });
        await page.goto(`/e2e/layout/index.html?testCoins&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.evaluate(el => {
          const bar = document.createElement("nav");
          bar.className = "md:hidden";
          bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
          el.after(bar);
        });
        await page.evaluate(() => document.fonts.ready);
        const network = main.getByRole("combobox", { name: FAUCET.network });
        const coin = main.getByRole("combobox", { name: FAUCET.coin });
        const address = main.getByRole("textbox");
        const action = main.getByRole("button", { name: FAUCET.request });
        await network.selectOption("sepolia");
        await coin.selectOption("USDC");
        const cases = [
          [FAUCET.refused, "Refused"], [FAUCET.unknown, "Check wallet"],
          [FAUCET.sent("Sepolia"), "Sent"], [FAUCET.registration, "Setup failed"],
        ];
        for (const [step, [detail, short]] of [...cases, ...cases].entries()) {
          const index = step % cases.length;
          if (step === cases.length) {
            await network.selectOption("sepolia");
            await coin.selectOption("USDC");
          }
          if (index === 3) {
            await network.selectOption("polkadex");
            await coin.selectOption("USDC");
          }
          // A different synthetic destination each time, including the local 32-byte key.
          await address.fill("0x" + String(index + 1).repeat(index === 3 ? 64 : 40));
          await address.press("Tab");
          await expect(action).toBeFocused();
          if (step < cases.length) await action.tap();
          else await page.keyboard.press("Enter");
          const outcome = main.getByRole(index === 2 ? "status" : "alert");
          await expect(outcome).toContainText(detail);
          const compact = width === 320 && text === 400;
          if (compact) {
            const cue = main.getByText(short, { exact: true });
            await expect.soft(cue).toBeVisible({ timeout: 400 });
            if (await cue.count()) expect.soft(await phraseVisible(cue, short), short).toBe(true);
          } else {
            expect.soft(await phraseVisible(outcome, detail.split(".")[0]), detail).toBe(true);
          }
          expect.soft(await action.evaluate(el => {
            const b = el.getBoundingClientRect();
            const x = b.x + b.width / 2;
            return [b.top + 1, b.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y))) &&
              [b.top - 4, b.bottom + 4].every(y => y >= 0 && y < innerHeight &&
                !document.elementFromPoint(x, y)?.closest("nav, header"));
          }), "request action stays visible").toBe(true);
          await expect(action).toBeFocused();
          expect(requests).toBe(step + 1);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      });
    }
  }
});

for (const interaction of ["scroll", "press", "space", "repeat", "prior press", "prior space", "released press", "desktop press"]) {
  test(`Test coins pending response respects a deliberate ${interaction}`, async ({ page }) => {
    const desktop = interaction === "desktop press";
    await page.setViewportSize({ width: desktop ? 1280 : 320, height: 720 });
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    let requests = 0;
    await page.route("**/faucet-api/**", async route => {
      requests++;
      await pending;
      await route.fulfill({ status: 503, json: { success: false } });
    });
    await page.goto("/e2e/layout/index.html?testCoins&text=" + (desktop ? 100 : 200));
    const main = page.getByRole("main");
    await main.getByRole("combobox", { name: FAUCET.network }).selectOption("sepolia");
    await main.getByRole("combobox", { name: FAUCET.coin }).selectOption("USDC");
    const input = main.getByRole("textbox");
    await input.fill("0x" + "aB13".repeat(10));
    await input.press("Tab");
    const action = main.getByRole("button");
    const press = async () => {
      const b = (await action.boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + 10);
      await page.mouse.down();
    };
    if (desktop || interaction === "prior press") await press();
    if (interaction === "prior space") await page.keyboard.down("Space");
    await page.keyboard.down("Enter");
    await expect(action).toHaveAttribute("aria-busy", "true");
    await expect(action).toHaveAttribute("aria-disabled", "true");
    await expect(input).toBeDisabled();
    await expect.poll(() => requests).toBe(1);
    if (interaction !== "repeat") await page.keyboard.up("Enter");
    if (interaction === "scroll") await page.evaluate(() => window.scrollBy(0, -240));
    if (interaction === "press") await press();
    if (interaction === "released press") {
      // A real pointer can land on an aria-disabled action.
      await press();
      await page.mouse.up();
    }
    if (interaction === "space") await page.keyboard.down("Space");
    const position = await page.evaluate(() => scrollY);
    finish();
    const warning = main.getByRole("alert");
    await expect(warning).toHaveText(FAUCET.unknown);
    await expect(action).toHaveAccessibleDescription(FAUCET.unknown);
    if (interaction === "press" || interaction === "prior press" || interaction === "scroll") {
      expect.soft(await page.evaluate(() => scrollY)).toBe(position);
    }
    if (desktop || interaction === "press" || interaction === "prior press") await page.mouse.up();
    if (interaction === "space" || interaction === "prior space") await page.keyboard.up("Space");
    if (interaction === "repeat") {
      await page.keyboard.down("Enter");
      await page.keyboard.up("Enter");
    }
    await expect(action).toBeFocused();
    if (interaction === "released press" || interaction === "press" || interaction === "prior press") {
      await expect.soft.poll(() => phraseVisible(warning, FAUCET.unknown.split(".")[0]),
        { message: "reveal the reply once the pointer is up", timeout: 900 }).toBe(true);
    }
    await input.focus();
    await input.fill("");
    await expect(warning).toHaveCount(0);
    expect(requests).toBe(1);
  });
}

for (const text of [100, 200, 400]) {
  test(`Test coins slow keyboard reply keeps the request still and reveals the result on retry at ${text}%`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    let requests = 0;
    let finish!: () => void;
    await page.route("**/faucet-api/**", async route => {
      requests++;
      await new Promise<void>(resolve => { finish = resolve; });
      await route.fulfill(requests === 1
        ? { status: 400, json: { success: false } }
        : { json: { success: true, amount: "1", token: "USDC" } });
    });
    await page.goto(`/e2e/layout/index.html?testCoins&text=${text}`);
    const main = page.getByRole("main");
    await main.evaluate(el => {
      const bar = document.createElement("nav");
      bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
      el.after(bar);
    });
    await page.evaluate(() => document.fonts.ready);
    await main.getByRole("combobox", { name: FAUCET.network }).selectOption("sepolia");
    await main.getByRole("combobox", { name: FAUCET.coin }).selectOption("USDC");
    const input = main.getByRole("textbox");
    await input.fill("0x" + "ab".repeat(20));
    await input.press("Tab");
    const action = main.getByRole("button");
    for (const attempt of [1, 2]) {
      await expect(action).toBeFocused();
      const height = (await action.boundingBox())!.height;
      await page.keyboard.press("Enter");
      await expect(action).toHaveAttribute("aria-busy", "true");
      await expect.poll(() => requests).toBe(attempt);
      expect.soft((await action.boundingBox())!.height).toBe(height);
      finish();
      const result = main.getByRole(attempt === 1 ? "alert" : "status");
      const cue = attempt === 1 ? FAUCET.refused.split(".")[0] : FAUCET.sent("Sepolia");
      await expect(result).toContainText(cue);
      if (text === 400) {
        const short = attempt === 1 ? "Refused" : "Sent";
        expect.soft(await phraseVisible(main.getByText(short, { exact: true }), short), short).toBe(true);
      } else expect.soft(await phraseVisible(result, cue), cue).toBe(true);
      await expect(action).toBeFocused();
      expect(requests).toBe(attempt);
    }
  });
}
