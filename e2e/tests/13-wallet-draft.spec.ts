import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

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
  const left = (await buy.boundingBox())!, right = (await sell.boundingBox())!;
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
