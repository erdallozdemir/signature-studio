/**
 * Automated accessibility scan (axe-core, WCAG 2.1 A/AA rules) and keyboard checks.
 * Automated scans catch only part of real accessibility issues.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { fillBasics, openApp, openTab } from "./utils";

async function scan(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // The signature preview shows the user's own colour choices.
    .exclude('[data-testid="preview-frame"]')
    .analyze();
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
  expect(summary).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  test(`no axe violations — ${theme} theme, every tab`, async ({ page }) => {
    test.slow(); // four full axe scans
    await page.emulateMedia({ colorScheme: theme });
    await openApp(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await fillBasics(page);
    await scan(page);
    for (const tab of ["Images", "Social", "Design"]) {
      await openTab(page, tab);
      await scan(page);
    }
  });
}

test("no axe violations in Turkish and inside dialogs", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: /TR/ }).click();
  await scan(page);
  await page.getByLabel("Ad soyad").fill("Ayşe");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write: () => Promise.reject(new Error("x")), writeText: () => Promise.reject(new Error("x")) } });
    document.execCommand = () => false;
  });
  await page.getByRole("button", { name: "Düz metin kopyala" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await scan(page);
});

test("keyboard: skip link, focus order and Escape closes dialogs", async ({ page }) => {
  await openApp(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to editor" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /EN/ })).toBeFocused();

  await fillBasics(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("x")) } });
    document.execCommand = () => false;
  });
  const button = page.getByRole("button", { name: "Copy plain text" });
  await button.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Copy manually" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("template picker and segmented controls work with the keyboard", async ({ page }) => {
  await openApp(page);
  await openTab(page, "Design");
  const classic = page.locator("input[name=template][value=classic]");
  await classic.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("input[name=template][value=corporate]")).toBeChecked();
});
