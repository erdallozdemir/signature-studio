/**
 * Responsive layout at the required widths. Saves full-page screenshots to
 * test-results/responsive/ for manual visual review (automated checks only
 * catch overflow, not typography or spacing quality).
 */
import { expect, test } from "@playwright/test";
import { fillBasics, openApp, openTab, preview } from "./utils";

const WIDTHS = [320, 375, 430, 768, 1024, 1440, 1920];

for (const width of WIDTHS) {
  test(`layout at ${width}px has no horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
    await openApp(page);
    await fillBasics(page);
    await page.getByLabel("Tagline").fill("Design that ships");

    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/responsive/${width}-edit.png`, fullPage: width < 1024 });

    for (const tab of ["Images", "Social", "Design"]) {
      await openTab(page, tab);
      expect(await overflow(), `${tab} tab overflows`).toBeLessThanOrEqual(0);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/responsive/${width}-design.png`, fullPage: width < 1024 });

    if (width < 1024) {
      await page.getByText("Preview & export", { exact: true }).click();
    }
    await expect(preview(page).getByText("Ayşe Yılmaz")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy for Gmail" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/responsive/${width}-preview.png`, fullPage: width < 1024 });
  });
}
