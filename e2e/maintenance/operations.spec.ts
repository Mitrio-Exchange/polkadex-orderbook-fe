import { LEGAL } from "../../src/lib/routes/legal";
import { expect, test } from "@playwright/test";

test("maintenance closes trading and keeps direct recovery and legal reachable",async({page})=>{
  await page.goto("./#/trading/PDEXUSDT");
  await expect(page.getByRole("heading",{name:"This app is closed for maintenance"})).toBeVisible();
  await page.getByRole("link",{name:"Take coins out directly"}).click();
  await expect(page.getByRole("heading",{name:"Take coins out directly"})).toBeVisible();
  await page.goto("./#" + LEGAL.terms);
  await expect(page.getByRole("heading",{name:/terms/i}).first()).toBeVisible();
});

for (const [theme, width] of [["light", 320], ["dark", 1280]] as const) {
  test(`shared link stays readable and opens by keyboard in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => socket.close());
    await page.goto("./#/trading/PDEXUSDT");
    const link = page.getByRole("link", { name: "Take coins out directly", exact: true });
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    await expect.soft(link).toHaveCSS("color", theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)", { timeout: 1000 });
    await link.press("Enter");
    await expect(page.getByRole("heading", { name: "Take coins out directly" })).toBeVisible();
  });
}
