/**
 * Clipboard, JSON settings and draft storage (Chromium).
 */
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { fillBasics, openApp, openTab, preview } from "./utils";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

async function readClipboard(page: Page) {
  return page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const item = items[0]!;
    const read = async (type: string) => (item.types.includes(type) ? (await item.getType(type)).text() : null);
    return { types: item.types, html: await read("text/html"), text: await read("text/plain") };
  });
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await fillBasics(page);
});

test("Copy for Gmail writes text/html and text/plain", async ({ page }) => {
  await page.getByRole("button", { name: "Copy for Gmail" }).click();
  await expect(page.getByTestId("toast")).toContainText("Formatted signature copied");
  const clip = await readClipboard(page);
  expect(clip.types).toEqual(expect.arrayContaining(["text/html", "text/plain"]));
  expect(clip.html).toContain('<table role="presentation"');
  expect(clip.html).toContain('href="tel:+902125550123"');
  expect(clip.html).not.toContain("mso-");
  expect(clip.text).toContain("Ayşe Yılmaz");
  expect(clip.text).toContain("Phone: +90 212 555 01 23");
});

test("Copy for Outlook uses the Outlook variant", async ({ page }) => {
  await page.getByRole("button", { name: "Copy for Outlook" }).click();
  await expect(page.getByTestId("toast")).toContainText("Formatted signature copied");
  const clip = await readClipboard(page);
  expect(clip.html).toContain("mso-line-height-rule:exactly");
});

test("Copy HTML source and plain text", async ({ page }) => {
  await page.getByRole("button", { name: "Copy HTML source" }).click();
  await expect(page.getByTestId("toast")).toContainText("HTML source copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^<table role="presentation"/);

  await page.getByRole("button", { name: "Copy plain text" }).click();
  await expect(page.getByTestId("toast")).toContainText("Plain text copied");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).not.toContain("<");
  // Windows clipboards convert \n to \r\n.
  expect(text.split(/\r?\n/)[0]).toBe("Ayşe Yılmaz");
});

test("when the clipboard is blocked, a manual copy dialog is shown (never a false success)", async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write: () => Promise.reject(new Error("denied")), writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => false;
  });
  await page.getByRole("button", { name: "Copy for Gmail" }).click();
  const dialog = page.getByRole("dialog", { name: "Copy manually" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("toast")).toHaveCount(0);
  await expect(dialog.frameLocator("iframe").getByText("Ayşe Yılmaz")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).last().click();

  await page.getByRole("button", { name: "Copy plain text" }).click();
  await expect(dialog.locator("textarea")).toHaveValue(/Ayşe Yılmaz/);
});

test("copy-event fallback still writes HTML when ClipboardItem is unavailable", async ({ page }) => {
  await page.evaluate(() => {
    // @ts-expect-error simulate an older browser
    delete window.ClipboardItem;
  });
  await page.getByRole("button", { name: "Copy for Gmail" }).click();
  await expect(page.getByTestId("toast")).toContainText("Formatted signature copied");
  const clip = await readClipboard(page);
  expect(clip.html).toContain("Ayşe Yılmaz");
});

test("JSON export → import round-trip", async ({ page }) => {
  await openTab(page, "Design");
  await page.getByText("Modern", { exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export settings (JSON)" }).click()]);
  expect(download.suggestedFilename()).toBe("ayse-yilmaz-settings.json");
  const json = await readFile((await download.path())!, "utf8");
  const parsed = JSON.parse(json);
  expect(parsed).toMatchObject({ format: "signature-studio/settings", version: 1 });
  expect(parsed.details.fullName).toBe("Ayşe Yılmaz");
  expect(json).not.toMatch(/blob:|data:|base64/);

  await page.getByRole("button", { name: "Clear all fields" }).click();
  await openTab(page, "Details");
  await expect(page.getByLabel("Full name")).toHaveValue("");

  await page.getByTestId("json-file").setInputFiles({ name: "s.json", mimeType: "application/json", buffer: Buffer.from(json) });
  await expect(page.getByTestId("toast")).toContainText("Settings imported");
  await expect(page.getByLabel("Full name")).toHaveValue("Ayşe Yılmaz");
  await expect(preview(page).getByText("Head of Design", { exact: true })).toBeVisible();
});

test("malicious or invalid JSON is rejected safely", async ({ page }) => {
  const input = page.getByTestId("json-file");
  const cases: [string, string, RegExp][] = [
    ["not json", "{oops", /isn't valid JSON/],
    ["other format", JSON.stringify({ hello: "world" }), /isn't a Signature Studio settings file/],
    [
      "css injection",
      JSON.stringify({ format: "signature-studio/settings", version: 1, details: {}, social: {}, design: { accentColor: "red;x:url(javascript:1)" } }),
      /invalid or unexpected values/,
    ],
    ["huge", JSON.stringify({ x: "a".repeat(70 * 1024) }), /too large/],
  ];
  for (const [name, body, message] of cases) {
    await input.setInputFiles({ name: `${name}.json`, mimeType: "application/json", buffer: Buffer.from(body) });
    await expect(page.getByTestId("toast")).toContainText(message);
  }
  // Existing data untouched.
  await expect(page.getByLabel("Full name")).toHaveValue("Ayşe Yılmaz");
});

test("draft saving is opt-in and can be deleted", async ({ page }) => {
  const toggle = page.getByLabel("Save draft on this device");
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Full name")).toHaveValue("");

  await fillBasics(page);
  await page.getByLabel("Save draft on this device").check();
  await expect(page.getByTestId("toast")).toContainText("Draft saving is on");
  await page.getByLabel("Tagline").fill("Saved tagline");
  await page.waitForTimeout(600);
  const stored = await page.evaluate(() => localStorage.getItem("signature-studio:draft"));
  expect(stored).toContain("Saved tagline");
  expect(stored).not.toMatch(/blob:|data:/);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Full name")).toHaveValue("Ayşe Yılmaz");
  await expect(page.getByLabel("Tagline")).toHaveValue("Saved tagline");
  await expect(page.getByLabel("Save draft on this device")).toBeChecked();

  await page.getByRole("button", { name: "Delete saved data" }).click();
  await expect(page.getByTestId("toast")).toContainText("Saved draft deleted");
  expect(await page.evaluate(() => localStorage.getItem("signature-studio:draft"))).toBeNull();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Full name")).toHaveValue("");
});
