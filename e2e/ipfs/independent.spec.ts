import { expect, test } from "@playwright/test";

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
