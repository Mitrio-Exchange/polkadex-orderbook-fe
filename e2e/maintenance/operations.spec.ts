import { expect, test } from "@playwright/test";

test("maintenance closes trading and keeps direct recovery and legal reachable",async({page})=>{
  await page.goto("./#/trading/PDEXUSDT");
  await expect(page.getByRole("heading",{name:"This app is closed for maintenance"})).toBeVisible();
  await page.getByRole("link",{name:"Take coins out directly"}).click();
  await expect(page.getByRole("heading",{name:"Take coins out directly"})).toBeVisible();
  await page.goto("./#/legal/terms");
  await expect(page.getByRole("heading",{name:/terms/i}).first()).toBeVisible();
});
