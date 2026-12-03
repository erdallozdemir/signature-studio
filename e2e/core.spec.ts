/**
 * Core flows — run on Chromium, Firefox and WebKit.
 */
import { expect, test } from "@playwright/test";
import { fillBasics, openApp, openTab, preview } from "./utils";

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test("filling the form updates the live preview", async ({ page }) => {
  await expect(page.getByText("Start typing your details")).toBeVisible();
  await fillBasics(page);
  const frame = preview(page);
  await expect(frame.getByText("Ayşe Yılmaz")).toBeVisible();
  await expect(frame.getByText("Head of Design")).toBeVisible();
  await expect(frame.locator('a[href="tel:+902125550123"]')).toHaveText("+90 212 555 01 23");
  await expect(frame.locator('a[href="mailto:ayse@example.com"]')).toBeVisible();
  await expect(frame.locator('a[href="https://example.com/"]')).toHaveText("example.com");
});

test("empty optional fields leave no trace and the meter updates", async ({ page }) => {
  await page.getByLabel("Full name").fill("Solo Name");
  const frame = preview(page);
  await expect(frame.getByText("Solo Name")).toBeVisible();
  await expect(frame.locator("a")).toHaveCount(0);
  await expect(frame.locator("img")).toHaveCount(0);
  await expect(page.getByTestId("gmail-meter")).toHaveAttribute("data-level", "ok");
  await expect(page.getByTestId("gmail-meter")).toContainText(/~\d[\d,]* \/ 10,000 characters/);
});

test("switching templates changes the layout", async ({ page }) => {
  await fillBasics(page);
  await openTab(page, "Design");
  const frame = preview(page);
  const markup = async () => frame.locator("body").innerHTML();
  const classic = await markup();
  for (const name of ["Corporate", "Minimal", "Modern"]) {
    await page.getByText(name, { exact: true }).click();
    await expect.poll(markup).not.toBe(classic);
  }
  await expect(frame.getByText("Head of Design", { exact: true })).toBeVisible(); // title kept exactly as typed
});

test("color and font customization reach the signature", async ({ page }) => {
  await fillBasics(page);
  await openTab(page, "Design");
  const hex = page.getByRole("textbox", { name: /Accent color — Hex value/ });
  await hex.fill("#b91c1c");
  await page.getByLabel("Signature font").selectOption("georgia");
  const frame = preview(page);
  await expect(frame.locator("td", { hasText: "Örnek Teknoloji" }).last()).toHaveCSS("color", "rgb(185, 28, 28)");
  await expect(frame.locator("td", { hasText: "Ayşe Yılmaz" }).last()).toHaveCSS("font-family", /Georgia/);
  await page.getByRole("button", { name: "Reset design" }).click();
  await expect(frame.locator("td", { hasText: "Ayşe Yılmaz" }).last()).toHaveCSS("font-family", /Arial/);
});

test("language switch keeps entered data and updates html lang", async ({ page }) => {
  await fillBasics(page);
  await page.getByRole("button", { name: /TR/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await expect(page.getByRole("heading", { name: "Bilgileriniz" })).toBeVisible();
  await expect(page.getByLabel("Ad soyad")).toHaveValue("Ayşe Yılmaz");
  await expect(preview(page).getByText("Ayşe Yılmaz")).toBeVisible();
  await expect(page.getByRole("button", { name: "Gmail için kopyala" })).toBeVisible();

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await expect(page.getByRole("heading", { name: "Bilgileriniz" })).toBeVisible();
  // Personal data is NOT persisted by default.
  await expect(page.getByLabel("Ad soyad")).toHaveValue("");
  await page.getByRole("button", { name: /EN/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("theme switch is independent of the preview background", async ({ page }) => {
  await fillBasics(page);
  const html = page.locator("html");
  const initial = await html.getAttribute("data-theme");
  await page.getByRole("button", { name: /Switch to (dark|light) theme/ }).click();
  await expect(html).not.toHaveAttribute("data-theme", initial ?? "");
  const theme = await html.getAttribute("data-theme");
  await expect(page.getByLabel("Full name")).toHaveValue("Ayşe Yılmaz");

  // Preview background toggles on its own.
  await page.getByText("Dark", { exact: true }).click();
  await expect(preview(page).locator("body")).toHaveCSS("background-color", "rgb(31, 31, 31)");
  await expect(html).toHaveAttribute("data-theme", theme ?? "");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(html).toHaveAttribute("data-theme", theme ?? "");
});

test("invalid input shows guidance and the app recovers", async ({ page }) => {
  const phone = page.getByLabel("Work phone");
  await phone.fill("0532 000 00 00");
  await phone.blur();
  await expect(page.getByText(/Add the country code/).first()).toBeVisible();
  await expect(preview(page).getByText("0532 000 00 00")).toBeVisible();
  await expect(preview(page).locator("a")).toHaveCount(0);

  const website = page.getByLabel("Website");
  await website.fill("javascript:alert(1)");
  await website.blur();
  await expect(page.getByText(/Enter a valid web address/).first()).toBeVisible();

  await phone.fill("+90 532 000 00 00");
  await website.fill("example.com");
  await expect(page.getByText(/Add the country code/)).toHaveCount(0);
  await expect(preview(page).locator('a[href="tel:+905320000000"]')).toBeVisible();
  await expect(preview(page).locator('a[href="https://example.com/"]')).toBeVisible();
});

test("XSS attempts are rendered as text", async ({ page }) => {
  let dialogs = 0;
  page.on("dialog", (dialog) => {
    dialogs += 1;
    void dialog.dismiss();
  });
  const payload = `<img src=x onerror=alert(1)><script>alert(2)</script>`;
  await page.getByLabel("Full name").fill(payload);
  await page.getByLabel("Tagline").fill(`"><svg onload=alert(3)>`);
  const frame = preview(page);
  await expect(frame.getByText(payload)).toBeVisible();
  await expect(frame.locator("script, svg, img[src='x']")).toHaveCount(0);
  expect(dialogs).toBe(0);
});

test("downloads an .htm file", async ({ page }) => {
  await fillBasics(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download .htm file" }).click()]);
  expect(download.suggestedFilename()).toBe("ayse-yilmaz.htm");
  const path = await download.path();
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(path!, "utf8");
  expect(html).toMatch(/^<!DOCTYPE html>/);
  expect(html).toContain("charset=utf-8");
  expect(html).toContain("mso-line-height-rule:exactly");
  expect(html).toContain("Ayşe Yılmaz");
  expect(html).not.toMatch(/<script|blob:|data:/);
});

test("editor tabs are keyboard accessible", async ({ page }) => {
  const details = page.getByRole("tab", { name: "Details" });
  await details.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Images" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Images" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Design" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Design" })).toBeVisible();
});
