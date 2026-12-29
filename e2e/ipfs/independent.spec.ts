import { expect, test } from "@playwright/test";
import { DEMO } from "../../src/copy/demo";
import { DAY_FIGURES } from "../../src/copy/dayFigures";
import { TERMS } from "../../src/copy/terms";
import { SHELL } from "../../src/copy/shell";
import { LIST_STATE } from "../../src/copy/listState";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";

test("loads the demo and all seven font faces from a nested release directory with external services blocked", async ({ page, baseURL }) => {
  const base = new URL(baseURL!);
  const outside: string[] = [];
  const fonts: string[] = [];
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) {
      outside.push(url.host);
      return route.abort();
    }
    if (route.request().resourceType() === "font") fonts.push(url.pathname);
    return route.continue();
  });
  await page.goto("./#/demo");
  await expect(page.getByRole("heading", { name: "Practice market" })).toBeVisible();
  const faces = await page.evaluate(async () => {
    const requested = [
      ...[400, 500, 600, 700].map(weight => `${weight} 16px "IBM Plex Sans"`),
      ...[400, 500, 600].map(weight => `${weight} 16px "IBM Plex Mono"`),
    ];
    return Promise.all(requested.map(async spec => (await document.fonts.load(spec)).some(face => face.status === "loaded")));
  });
  expect(faces).toEqual(Array(7).fill(true));
  expect(new Set(fonts).size).toBe(7);
  expect(fonts.every(path => path.startsWith(base.pathname))).toBe(true);
  expect(outside).toEqual([]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Practice market" })).toBeVisible();
  await expect(page.locator('head meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  const violation = await page.evaluate(() => new Promise<string>(resolve => {
    document.addEventListener("securitypolicyviolation", event => resolve(event.effectiveDirective), { once: true });
    const probe = document.createElement("script");
    probe.textContent = "void 0";
    document.head.append(probe);
  }));
  expect(violation).toBe("script-src-elem");
});

test("opens Markets without resuming a legacy Drive session", async ({ page }) => {
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    const reads: string[] = [];
    Object.assign(window, { driveReads: reads });
    Storage.prototype.getItem = function (key) {
      if (key === "gDrive" || key === "unrelatedMarker") reads.push(key);
      return read.call(this, key);
    };
    localStorage.setItem("gDrive", "null");
    localStorage.setItem("unrelatedMarker", "null");
  });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("./#/markets");
  await expect(page.getByRole("link", { name: "Try demo" })).toBeVisible();
  // The Polkadot keyring enumerates every storage entry. Only a Drive-specific
  // read exceeds the control key during startup.
  const reads = await page.evaluate(() => (window as unknown as { driveReads: string[] }).driveReads);
  expect(reads.filter(key => key === "gDrive")).toHaveLength(reads.filter(key => key === "unrelatedMarker").length);
  await page.getByRole("link", { name: "Try demo" }).click();
  await expect(page.getByRole("heading", { name: "Practice market" })).toBeVisible();
});

test("ships the wallet and Markets without the Drive upload client in the loaded scripts", async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on("response", response => {
    if (response.request().resourceType() === "script") scripts.push(response.text());
  });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("./#/markets");
  await expect(page.getByRole("link", { name: "Try demo" })).toBeVisible();
  const code = (await Promise.all(scripts)).join("\n");
  expect(code.length).toBeGreaterThan(0);
  const driveMarkers = ["GDriveExternalAccountStore", "/auth/drive.appdata", "/discovery/v1/apis/drive/v3/rest"];
  expect(driveMarkers.filter(marker => code.includes(marker))).toEqual([]);
});

for (const width of [320, 768, 1440]) {
  test(`opens Home directly and keeps the four main destinations usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("./#/");
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible({ timeout: 10000 });
    const nav = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Home", exact: true }) }).filter({ visible: true });
    for (const name of ["Home", "Markets", "Trade", "Funds"]) {
      await expect(nav.getByRole("link", { name, exact: true })).toBeInViewport();
    }
    const rect = await nav.boundingBox();
    if (width < 768) expect(rect!.y + rect!.height).toBeGreaterThanOrEqual(799);
    await nav.getByRole("link", { name: "Markets", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Markets", exact: true })).toBeVisible();
    await nav.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Buy coins", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

test("all four mobile tab labels fit inside their tap targets at double text size", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("./#/");
  const nav = page.getByRole("navigation", { name: "Main pages" });
  await expect(nav.getByRole("link")).toHaveCount(4);
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  for (const link of await nav.getByRole("link").all()) {
    const fits = await link.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const text = range.getBoundingClientRect();
      const tap = element.getBoundingClientRect();
      return text.left >= tap.left && text.right <= tap.right && tap.height >= 44;
    });
    expect(fits, await link.textContent() ?? "").toBe(true);
  }
});

test("opens direct recovery on a nested static host with the trading gateway offline",async({page,baseURL})=>{
  const origin=new URL(baseURL!).origin;
  const outside:string[]=[];
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){outside.push(url.hostname);return route.abort();}
    return route.continue();
  });
  await page.routeWebSocket(/.*/,ws=>ws.close());
  await page.goto("./#/exit");
  await expect(page.getByRole("heading",{name:"Take coins out directly"})).toBeVisible();
  await expect(page.getByText("We could not check if you can take your coins out. Try again soon.")).toBeVisible({timeout:25000});
  await expect(page.getByRole("button",{name:"Check again"})).toBeVisible();
  expect(outside).toEqual([]);
  await expect(page.getByRole("button",{name:"Connect wallet"})).toHaveCount(0);
});

test("searches help on a nested static host with every external service blocked", async ({ page, baseURL }) => {
  const outside: string[] = [];
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    outside.push(url.hostname);
    return route.abort();
  });
  await page.routeWebSocket(/.*/, socket => { outside.push("websocket"); return socket.close(); });
  await page.goto("./#/help?topic=waits");
  await expect(page.getByRole("heading", { name: "Check a waiting trade" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open History" })).toHaveAttribute("href", "#/wallet/activity");
  await page.getByRole("searchbox").fill("backup file");
  await expect(page.getByRole("heading", { name: "Get your keys or coins back" })).toBeVisible();
  await page.getByRole("button", { name: "Review support details" }).click();
  await expect(page.getByLabel("Details to share")).toContainText('"hosting": "ipfs"');
  expect(outside).toEqual([]);
});

for (const width of [320, 768, 1280]) {
  test("opens risk information without losing the market at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("./#/markets");
    const footer = page.getByRole("contentinfo");
    const link = footer.getByRole("link", { name: "Trading risks" });
    await expect(link).toBeVisible({ timeout: 5000 });
    const opened = page.waitForEvent("popup");
    await link.click();
    const reference = await opened;
    await expect(reference.getByRole("heading", { name: "Trading risks", level: 1 })).toBeVisible();
    await expect(reference).toHaveURL(/#\/risks$/);
    await expect(page).toHaveURL(/#\/markets$/);
    expect(await reference.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await reference.close();
  });
}

for (const theme of ["dark", "light"]) {
  test(`the active phone page stays readable after navigation in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("./#/");
    const nav = page.getByRole("navigation", { name: "Main pages" });
    const markets = nav.getByRole("link", { name: "Markets", exact: true });
    await markets.press("Enter");
    await expect(markets).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Home", exact: true })).not.toHaveAttribute("aria-current", "page");
    await expect.soft(markets).toHaveCSS("color", theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)", { timeout: 700 });
    await expect.soft(markets).toHaveCSS("border-bottom-color", "rgb(230, 0, 122)", { timeout: 700 });
    await expect(markets).toHaveCSS("border-bottom-width", "2px", { timeout: 700 });
    await expect(markets).toBeInViewport({ ratio: 1 });
  });
}

for (const [theme, width] of [["light", 320], ["dark", 1280]] as const) {
  test(`shared link stays readable and opens by keyboard in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("./#/trading/PDEXUSDT");
    const link = page.getByRole("link", { name: "Help with this page", exact: true });
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    await expect.soft(link).toHaveCSS("color", theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)", { timeout: 1000 });
    const opened = page.waitForEvent("popup");
    await link.press("Enter");
    const help = await opened;
    await expect(help).toHaveURL(/#\/help\?topic=limits$/);
    await expect(page).toHaveURL(/#\/trading\/PDEXUSDT$/);
    await help.close();
  });
}

test.describe("direct recovery targets", () => {
  test.use({ hasTouch: true });
  for (const [width, size] of [[320, 100], [320, 200], [1280, 100]]) {
    test(`separates Help and Home at ${width}px with ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.goto("./#/exit");
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const help = page.getByRole("link", { name: "Help with this page" });
      const home = page.getByRole("link", { name: "Back to Home" });
      await expect(help).toBeVisible();
      await expect(home).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await help.focus();
      await page.keyboard.press("Tab");
      await expect(home).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(help).toBeFocused();
      const a = (await help.boundingBox())!;
      const b = (await home.boundingBox())!;
      for (const box of [a, b]) {
        expect.soft(box.height).toBeGreaterThanOrEqual(44);
        expect.soft(box.width).toBeGreaterThanOrEqual(44);
        expect.soft(box.x).toBeGreaterThanOrEqual(0);
        expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
      }
      expect(Math.max(b.x - a.x - a.width, b.y - a.y - a.height)).toBeGreaterThanOrEqual(8);
    });
  }
});

for (const [theme, width, size] of [["dark", 1280, 100], ["light", 320, 100], ["dark", 320, 200]] as const) {
  test(`offline warning keeps recovery guidance readable in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("./#/markets");
    await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    const warning = page.getByRole("alert").filter({ hasText: "No connection" });
    await expect(warning).toBeVisible({ timeout: 25000 });
    await expect(warning).toContainText(/waiting trades.*History.*do not try again/i, { timeout: 25000 });
    await page.evaluate(() => document.fonts.ready);
    const painted = await warning.evaluate(el => {
      const style = getComputedStyle(el);
      const context = document.createElement("canvas").getContext("2d")!;
      const alpha = (color: string) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        return context.getImageData(0, 0, 1, 1).data[3] / 255;
      };
      return {
        tint: alpha(style.backgroundColor), edge: alpha(style.borderBottomColor),
        text: style.color, overflow: el.scrollWidth - el.clientWidth, vertical: el.scrollHeight - el.clientHeight,
      };
    });
    expect.soft(painted.tint).toBeCloseTo(0.12, 2);
    expect.soft(painted.edge).toBeCloseTo(0.45, 2);
    expect.soft(painted.text).toBe(theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)");
    expect(painted.overflow).toBe(0);
    expect(painted.vertical).toBeLessThanOrEqual(0);
    const funds = page.getByRole("link", { name: "Funds", exact: true }).filter({ visible: true }).first();
    await funds.focus();
    await expect(funds).toBeFocused();
    const unobstructed = await funds.evaluate(link => {
      const rect = link.getBoundingClientRect();
      return link.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    });
    expect.soft(unobstructed).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Funds", exact: true })).toBeVisible();
  });
}

for (const theme of ["dark", "light"] as const) {
  for (const width of [320, 1280]) {
    test(`primary wallet button keeps its label readable on hover and keyboard focus in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.goto("./#/markets");
      const wallet = page.getByRole("banner").getByRole("button", { name: "Connect wallet", exact: true });
      const pink = "rgb(230, 0, 122)";
      const glow = /rgba\(230, 0, 122, 0\.2\).*4px/;
      await expect(wallet).toHaveCSS("background-color", pink);
      await wallet.hover();
      await expect.soft(wallet).toHaveCSS("box-shadow", glow, { timeout: 1000 });
      await expect.soft(wallet).toHaveCSS("background-color", pink, { timeout: 500 });
      await expect(wallet).toHaveCSS("color", "rgb(255, 255, 255)");
      await page.mouse.move(0, 0);
      await expect(wallet).toHaveCSS("box-shadow", "none");
      await wallet.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(wallet).toBeFocused();
      await expect.soft(wallet).toHaveCSS("outline-width", "2px", { timeout: 500 });
      await expect.soft(wallet).toHaveCSS("outline-color", theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)", { timeout: 500 });
      await expect.soft(wallet).toHaveCSS("box-shadow", glow, { timeout: 1000 });
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(wallet).toBeFocused();

      // A temporarily unavailable action can remain in the keyboard order.
      await wallet.evaluate(button => button.setAttribute("aria-disabled", "true"));
      await page.keyboard.press("Shift+Tab");
      await wallet.hover();
      await expect(wallet).toHaveCSS("box-shadow", "none");
      await page.keyboard.press("Tab");
      await expect(wallet).toBeFocused();
      await expect(wallet).toHaveCSS("outline-width", "2px");
      await wallet.evaluate(button => button.removeAttribute("aria-disabled"));

      // Exercise the same rendered button in its native disabled state without a wallet request.
      await wallet.evaluate(button => button.setAttribute("disabled", ""));
      await wallet.hover();
      await expect(wallet).toHaveCSS("opacity", "0.5");
      await expect.soft(wallet).toHaveCSS("background-color", pink, { timeout: 500 });
      await expect(wallet).toHaveCSS("box-shadow", "none");
    });
  }
}

for (const [width, theme] of [[320, "light"], [1280, "dark"]] as const) {
  test(`Markets search instruction survives a failed read at ${width}px with double text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.goto("./#/markets");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const main = page.getByRole("main");
    const search = main.getByRole("textbox", { name: MARKET_SWITCH.search });
    await search.fill("missing");
    const problem = main.getByRole("alert").filter({ hasText: /check your connection and try again/i });
    await expect(problem).toBeVisible({ timeout: 20000 });
    await expect(main.getByText(MARKET_SWITCH.noMatch)).toHaveCount(0);
    await expect.soft(main.getByText(MARKET_SWITCH.search, { exact: true })).toBeVisible({ timeout: 700 });
    await search.clear();
    await expect(search).toBeFocused();
    await expect(problem).toBeVisible();
    await expect(search).toHaveAccessibleName(MARKET_SWITCH.search);
    expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const width of [320, 1280]) {
  test(`trading retries only the market list after an offline read at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const requests: string[] = [];
    await page.route("https://**/*", route => {
      const request = route.request();
      if (new URL(request.url()).pathname.endsWith("/v1/markets") || request.method() !== "GET")
        requests.push(request.method());
      return route.abort();
    });
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("./#/trading/UnitVQ?view=simple");
    const main = page.getByRole("main");
    const selector = main.getByRole("combobox", { name: MARKET_SWITCH.label });
    await expect(main.getByText(MARKET_SWITCH.failed)).toBeVisible({ timeout: 20000 });
    await expect(main.getByText(MARKET_SWITCH.none)).toHaveCount(0);
    await expect(selector).toHaveValue("UnitVQ");
    await main.getByRole("button", { name: "Advanced", exact: true }).click();
    await expect(main.getByText(MARKET_SWITCH.lookupFailed)).toBeVisible();
    await expect(page.getByText(/GET \/v1\/markets|Failed to fetch/i)).toHaveCount(0);
    const retry = main.getByRole("button", { name: "Retry market list", exact: true });
    await expect(retry).toBeVisible({ timeout: 900 });
    await retry.scrollIntoViewIfNeeded();
    await expect(retry).toBeInViewport({ ratio: 0.99 });
    const before = requests.length;
    if (width === 320) await retry.click();
    else await retry.press("Enter");
    await expect(main.getByText(MARKET_SWITCH.failed)).toBeVisible({ timeout: 20000 });
    await expect.poll(() => requests.slice(before), { timeout: 1500 }).toEqual(["GET"]);
    await expect(retry).toBeFocused();
    await expect(selector).toHaveValue("UnitVQ");
    await expect(page.getByText(/GET \/v1\/markets|Failed to fetch/i)).toHaveCount(0);
    expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const width of [320, 1280]) {
  test(`stalled market list offers a read-only retry at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.clock.install();
    const methods: string[] = [];
    await page.route("https://**/*", route => {
      const request = route.request();
      if (new URL(request.url()).pathname.endsWith("/v1/markets")) {
        methods.push(request.method());
        return; // Leave the response pending until the app aborts it.
      }
      if (request.method() !== "GET") methods.push(request.method());
      return route.abort();
    });
    await page.routeWebSocket("wss://**/*", () => {});
    await page.goto("./#/trading/UnitVQ?view=simple");
    const main = page.getByRole("main");
    const retry = main.getByRole("button", { name: MARKET_SWITCH.retry });
    await expect(main.getByText(MARKET_SWITCH.loading)).toBeVisible();
    await expect.poll(() => methods).toEqual(["GET"]);
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    for (let attempt = 1; attempt <= 2; attempt++) {
      await expect(main.getByText(MARKET_SWITCH.loading)).toBeVisible();
      await page.clock.fastForward(15_001);
      await expect(main.getByText(MARKET_SWITCH.failed)).toBeVisible({ timeout: 1500 });
      await expect(main.getByText(MARKET_SWITCH.none)).toHaveCount(0);
      await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("UnitVQ");
      await expect(main.getByText(DAY_FIGURES.last, { exact: true }).locator("..")).toHaveText(`${DAY_FIGURES.last}-`);
      await expect(retry).toBeEnabled();
      if (attempt === 1) {
        if (width === 320) await retry.click();
        else await retry.press("Enter");
        await expect.poll(() => methods).toEqual(["GET", "GET"]);
      }
    }
    await expect(retry).toBeFocused();
    expect(methods).toEqual(["GET", "GET"]);
  });
}

for (const [width, theme, text] of [[320, "light", 100], [320, "dark", 200], [1280, "dark", 100], [1280, "light", 200]] as const) {
  test(`Markets page retries only the list after stalls at ${width}px in ${theme} with ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.clock.install();
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    const methods: string[] = [];
    await page.route("https://**/*", route => {
      const request = route.request();
      if (new URL(request.url()).pathname.endsWith("/v1/markets")) {
        methods.push(request.method());
        return;
      }
      if (request.method() !== "GET") methods.push(request.method());
      return route.abort();
    });
    await page.routeWebSocket("wss://**/*", () => {});
    await page.goto("./#/markets");
    await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
    const main = page.getByRole("main");
    const search = main.getByRole("textbox", { name: MARKET_SWITCH.search });
    const retry = main.getByRole("button", { name: MARKET_SWITCH.retry });
    const checkFocus = async () => {
      await expect(retry).toBeFocused();
      // Being in the viewport does not mean the sticky phone nav leaves the button usable.
      const visible = await retry.evaluate(button => {
        const { top, bottom, left, width } = button.getBoundingClientRect();
        return [top + 2, bottom - 2].map(y => document.elementFromPoint(left + width / 2, y) === button);
      });
      expect.soft(visible, "both edges of the focused retry are unobstructed").toEqual([true, true]);
    };
    await search.fill("dot");
    await expect.poll(() => methods).toEqual(["GET"]);
    for (const attempt of [1, 2]) {
      const spinner = main.getByRole("status", { name: SHELL.loading });
      await expect(spinner).toBeVisible();
      const offset = await spinner.evaluate(el => {
        const box = el.getBoundingClientRect();
        const parent = el.parentElement!.getBoundingClientRect();
        return Math.abs((box.left + box.right - parent.left - parent.right) / 2);
      });
      expect.soft(offset, "the list indicator stays centred during both reads").toBeLessThanOrEqual(1);
      await page.clock.fastForward(15_001);
      await expect(main.getByRole("alert").filter({ hasText: LIST_STATE.failed })).toBeVisible();
      await expect(main.getByText(MARKET_SWITCH.noMatch)).toHaveCount(0);
      await expect(search).toHaveValue("dot");
      await expect(retry).toBeVisible({ timeout: 1000 });
      await expect(retry).toBeEnabled();
      if (attempt === 1) {
        await expect(search).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(main.getByRole("link", { name: DEMO.enter })).toBeFocused();
        await page.keyboard.press("Tab");
        await checkFocus();
        await retry.scrollIntoViewIfNeeded();
        await expect(retry).toBeInViewport({ ratio: 0.99 });
        if (width === 320 && text === 100) await retry.click();
        else await retry.press("Enter");
        await expect.poll(() => methods).toEqual(["GET", "GET"]);
        await expect(retry).toBeDisabled();
        await checkFocus();
        await page.keyboard.press("Space");
      }
    }
    await checkFocus();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(methods).toEqual(["GET", "GET"]);
    expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
