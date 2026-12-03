/**
 * Final audit — core functionality that every engine must support
 * (Chromium, Firefox, WebKit) plus responsive light/dark layouts.
 * Clipboard *reading* is Chromium-only in Playwright, so cross-engine copy
 * checks capture the data handed to the clipboard instead.
 */
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { inspectImage, jpegWithExif, openApp, openTab, pngWithText, preview } from "../utils";
import { PERSON, TEMPLATES, chooseTemplate, expectCleanExport, fillPerson, fillSocial, hrefs, save, upload } from "./helpers";

test("core flow on this engine: details, social, templates, images, circle PNG, .htm, JSON, theme/lang", async ({ page, browserName }) => {
  test.slow(); // long end-to-end journey
  await openApp(page);
  await fillPerson(page);
  await fillSocial(page);
  for (const id of TEMPLATES) {
    await chooseTemplate(page, id);
    await expect(preview(page).getByText(PERSON.fullName)).toBeVisible();
    await expect(preview(page).locator('a[href="mailto:ayse@example.com"]').first()).toBeVisible();
  }
  await upload(page, "logo", "logo.png", "image/png", await pngWithText(page, 600, 200, false));
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 600, 600));
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  await expect(page.getByTestId("photo-thumb")).toBeVisible();
  await expect(preview(page).locator('img[src^="blob:"]')).toHaveCount(2);

  const [photoFile] = await Promise.all([page.waitForEvent("download"), page.getByTestId("slot-photo").getByRole("button", { name: "Download optimized image" }).click()]);
  const photo = await inspectImage(page, await readFile((await photoFile.path())!));
  expect([photo.width, photo.height, photo.cornerAlpha, photo.centerAlpha]).toEqual([160, 160, 0, 255]);

  // Rich copy hands both flavours to the clipboard on every engine.
  await page.evaluate(() => {
    const w = window as unknown as { __copied: Record<string, string>[] };
    w.__copied = [];
    const record = (data: Record<string, string>) => w.__copied.push(data);
    if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
      navigator.clipboard.write = async (items: ClipboardItem[]) => {
        const data: Record<string, string> = {};
        for (const type of items[0]!.types) data[type] = await (await items[0]!.getType(type)).text();
        record(data);
      };
    } else {
      document.addEventListener("copy", (e) => setTimeout(() => record({ "text/html": e.clipboardData?.getData("text/html") ?? "" })));
    }
  });
  await page.getByRole("button", { name: "Copy for Gmail" }).click();
  const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
  await dialog.getByText("Export without local images").click();
  await dialog.getByTestId("local-continue").click();
  await expect(page.getByTestId("toast").last()).toContainText("Formatted signature copied");
  const copied = await page.evaluate(() => (window as unknown as { __copied: Record<string, string>[] }).__copied);
  expect(copied[0]?.["text/html"]).toContain(PERSON.fullName);
  expectCleanExport(copied[0]!["text/html"]!);

  const htm = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .htm file" }).click();
  await dialog.getByText("Export without local images").click();
  await dialog.getByTestId("local-continue").click();
  const html = await readFile((await (await htm).path())!, "utf8");
  expect(hrefs(html)).toContain("mailto:ayse@example.com");
  expectCleanExport(html);
  await save(`browsers/${browserName}-signature.htm`, html);

  const [jsonFile] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export settings (JSON)" }).click()]);
  const json = await readFile((await jsonFile.path())!, "utf8");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await page.getByTestId("json-file").setInputFiles({ name: "s.json", mimeType: "application/json", buffer: Buffer.from(json) });
  await expect(page.getByLabel("Full name")).toHaveValue(PERSON.fullName);

  await page.getByRole("button", { name: /TR/ }).click();
  await page.getByRole("button", { name: /temaya geç/i }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await expect(page.getByLabel("Ad soyad")).toHaveValue(PERSON.fullName);
  await page.screenshot({ path: `audit-artifacts/browsers/${browserName}-tr.png` });
});

const WIDTHS = [320, 375, 430, 768, 1024, 1440, 1920];
for (const theme of ["light", "dark"] as const) {
  for (const width of WIDTHS) {
    test(`responsive ${width}px ${theme}: no overflow, no clipped controls, everything reachable`, async ({ page, browserName }) => {
      test.skip(browserName !== "chromium" && width !== 375 && width !== 1440, "other engines: one mobile and one desktop width");
      test.slow(browserName !== "chromium", "Firefox/WebKit start and lay out more slowly on this machine");
      await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await fillPerson(page);
      const problems = async (where: string) => {
        const found = await page.evaluate(() => {
          const out: string[] = [];
          if (document.documentElement.scrollWidth > innerWidth) out.push(`page overflow ${document.documentElement.scrollWidth - innerWidth}px`);
          document.querySelectorAll<HTMLElement>("button, a, label, [role=tab], select, input:not([type=range]):not(.sr-only)").forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || el.closest(".sr-only") || getComputedStyle(el).visibility === "hidden") return;
            if (r.right > innerWidth + 1 && !el.closest("[role=tablist]")) out.push(`offscreen: ${el.textContent?.trim().slice(0, 30) || el.getAttribute("aria-label")}`);
            if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== "visible" && el.tagName !== "INPUT" && el.tagName !== "SELECT")
              out.push(`clipped: ${el.textContent?.trim().slice(0, 30)}`);
          });
          const tabs = document.querySelector("[role=tablist]");
          if (tabs && tabs.scrollWidth > tabs.clientWidth + 1) out.push("editor tabs need horizontal scrolling");
          return out;
        });
        expect(found, `${width}px ${theme} ${where}`).toEqual([]);
      };
      await problems("details");
      for (const tab of ["Images", "Social", "Design"]) {
        await openTab(page, tab);
        await problems(tab);
      }
      if (width < 1024) await page.getByText("Preview & export", { exact: true }).click();
      await expect(preview(page).getByText(PERSON.fullName)).toBeVisible();
      const copy = page.getByRole("button", { name: "Copy for Gmail" });
      await copy.scrollIntoViewIfNeeded();
      await expect(copy).toBeInViewport();
      await problems("preview");
      if (browserName === "chromium" && (width === 375 || width === 1440)) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(400);
        await page.screenshot({ path: `audit-artifacts/responsive/${width}-${theme}-preview.png`, fullPage: width < 1024 });
      }
    });
  }
}
