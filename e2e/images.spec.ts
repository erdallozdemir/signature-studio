/**
 * Image pipeline in a real browser (Canvas): upload, validation, crop,
 * resize, circular PNG, metadata removal and the local-image export flow.
 */
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { findMetadata } from "../src/lib/image/validate";
import { fillBasics, inspectImage, jpegWithExif, openApp, openTab, pngWithText, preview, SECRET_MARKER, webp } from "./utils";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

async function upload(page: Page, role: "logo" | "photo", name: string, mimeType: string, buffer: Buffer) {
  await page.getByTestId(`${role}-file`).setInputFiles({ name, mimeType, buffer });
}

async function downloadOptimized(page: Page, role: "logo" | "photo") {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId(`slot-${role}`).getByRole("button", { name: "Download optimized image" }).click(),
  ]);
  return { name: download.suggestedFilename(), bytes: await readFile((await download.path())!) };
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await fillBasics(page);
  await openTab(page, "Images");
});

test("source fixtures really contain metadata", async ({ page }) => {
  const jpeg = await jpegWithExif(page);
  expect(findMetadata(new Uint8Array(jpeg))).toContain("exif");
  expect(jpeg.includes(SECRET_MARKER)).toBe(true);
  const png = await pngWithText(page);
  expect(findMetadata(new Uint8Array(png))).toContain("text");
});

test("photo upload: square crop, circular transparent PNG at 2x, EXIF/GPS removed", async ({ page }) => {
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 900, 600));
  await expect(page.getByTestId("photo-thumb")).toBeVisible();
  await expect(preview(page).locator('img[alt="Ayşe Yılmaz"]')).toHaveAttribute("width", "80");

  const { name, bytes } = await downloadOptimized(page, "photo");
  expect(name).toBe("photo@2x.png");
  expect(findMetadata(new Uint8Array(bytes))).toEqual([]);
  expect(bytes.includes(SECRET_MARKER)).toBe(false);
  const info = await inspectImage(page, bytes);
  expect(info).toMatchObject({ width: 160, height: 160, cornerAlpha: 0, centerAlpha: 255 });
});

test("square photo exports as JPEG without metadata", async ({ page }) => {
  await page.getByText("Square", { exact: true }).click();
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 600, 600));
  await expect(page.getByTestId("photo-thumb")).toBeVisible();
  await page.getByRole("slider", { name: "Photo size" }).fill("100");
  await expect(page.getByText("200 × 200 px")).toBeVisible();
  const { name, bytes } = await downloadOptimized(page, "photo");
  expect(name).toBe("photo@2x.jpg");
  expect(findMetadata(new Uint8Array(bytes))).toEqual([]);
  expect(bytes.includes(SECRET_MARKER)).toBe(false);
  expect(await inspectImage(page, bytes)).toMatchObject({ width: 200, height: 200, cornerAlpha: 255 });
});

test("logo upload keeps aspect ratio, resizes and strips PNG text chunks", async ({ page }) => {
  await upload(page, "logo", "logo.png", "image/png", await pngWithText(page, 600, 200));
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  await page.getByRole("slider", { name: "Logo width" }).fill("150");
  await expect(preview(page).locator("img").first()).toHaveAttribute("width", "150");
  await expect(preview(page).locator("img").first()).toHaveAttribute("height", "50");
  await expect(page.getByText("300 × 100 px")).toBeVisible();
  const { name, bytes } = await downloadOptimized(page, "logo");
  expect(name).toBe("logo@2x.png");
  expect(findMetadata(new Uint8Array(bytes))).toEqual([]);
  expect(await inspectImage(page, bytes)).toMatchObject({ width: 300, height: 100 });
  // Dark shapes on a transparent background → visibility warning.
  await expect(page.getByText(/dark on a transparent background/)).toBeVisible();
});

test("WebP is accepted", async ({ page }) => {
  await upload(page, "logo", "logo.webp", "image/webp", await webp(page));
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
});

test("crop dialog works with the keyboard and changes the output", async ({ page }) => {
  await upload(page, "logo", "logo.png", "image/png", await pngWithText(page, 600, 200, false));
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  await page.getByRole("button", { name: "Crop" }).click();
  const dialog = page.getByRole("dialog", { name: "Crop image" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("600 × 200 px selected")).toBeVisible();
  const frame = dialog.getByTestId("crop-frame");
  await frame.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press("Shift+ArrowLeft"); // shrink width
  await expect(dialog.getByText(/^(5[0-9]{2}|4[0-9]{2}) × 200 px selected$/)).toBeVisible();
  await dialog.getByTestId("crop-apply").click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => Number(await preview(page).locator("img").first().getAttribute("height"))).toBeGreaterThan(40);
});

test("crop frame can be dragged with the mouse", async ({ page }) => {
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 900, 600));
  await page.getByRole("button", { name: "Crop" }).click();
  const dialog = page.getByRole("dialog", { name: "Crop image" });
  const corner = dialog.locator('[data-corner="se"]');
  const box = (await corner.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 120, box.y - 120, { steps: 6 });
  await page.mouse.up();
  const label = await dialog.locator("#crop-size").textContent();
  const [w, h] = (label ?? "").match(/\d+/g)!.map(Number);
  expect(w).toBe(h);
  expect(w).toBeLessThan(600);
  await dialog.getByRole("button", { name: "Cancel" }).first().click();
  await expect(dialog).toBeHidden();
});

test("rejects SVG, disguised and corrupt files", async ({ page }) => {
  await upload(page, "logo", "logo.png", "image/png", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'));
  await expect(page.locator("main [role=alert]")).toHaveText(/SVG files are not accepted/);

  await upload(page, "logo", "photo.jpg", "image/jpeg", Buffer.from("MZ this is actually an executable"));
  await expect(page.locator("main [role=alert]")).toHaveText(/Unsupported file/);

  const jpeg = await jpegWithExif(page, 300, 300);
  const corrupt = Buffer.concat([jpeg.subarray(0, 400), Buffer.alloc(200, 0x00)]);
  await upload(page, "logo", "broken.jpg", "image/jpeg", corrupt);
  await expect(page.locator("main [role=alert]")).toHaveText(/damaged|couldn't be decoded/);

  // The app recovers: a valid file still works afterwards.
  await upload(page, "logo", "ok.webp", "image/webp", await webp(page));
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
});

test("rejects oversized pixel dimensions before decoding", async ({ page }) => {
  // A PNG header claiming 20000×20000 pixels (no real pixel data).
  const header = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x4e, 0x20, 0x00, 0x00, 0x4e, 0x20, 8, 6, 0, 0, 0, 0, 0, 0, 0,
  ]);
  await upload(page, "photo", "bomb.png", "image/png", header);
  await expect(page.locator("main [role=alert]")).toHaveText(/too large/);
});

test("remove clears the image from the preview", async ({ page }) => {
  await upload(page, "logo", "logo.webp", "image/webp", await webp(page));
  await expect(preview(page).locator("img")).toHaveCount(1);
  await page.getByTestId("slot-logo").getByRole("button", { name: "Remove" }).click();
  await expect(preview(page).locator("img")).toHaveCount(0);
});

test.describe("exporting with local images", () => {
  test.beforeEach(async ({ page }) => {
    await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page));
    await expect(page.getByTestId("photo-thumb")).toBeVisible();
    await expect(page.getByText("Preview vs. export")).toBeVisible();
  });

  test("export without local images keeps everything else", async ({ page }) => {
    await page.getByRole("button", { name: "Copy for Gmail" }).click();
    const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
    await expect(dialog).toBeVisible();
    await dialog.getByText("Export without local images").click();
    await dialog.getByTestId("local-continue").click();
    await expect(page.getByTestId("toast")).toContainText("Formatted signature copied");
    const html = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return (await items[0]!.getType("text/html")).text();
    });
    expect(html).toContain("Ayşe Yılmaz");
    expect(html).not.toContain("blob:");
    expect(html).not.toContain("<img");
  });

  test("export with a public HTTPS URL uses it", async ({ page }) => {
    await page.getByRole("button", { name: "Copy for Outlook" }).click();
    const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
    await dialog.getByText("Add a public HTTPS link").click();
    const input = dialog.getByLabel("Public image URL for the photo");
    await input.fill("http://insecure.example/photo.png");
    await dialog.getByTestId("local-continue").click();
    await expect(dialog.getByText("Enter an absolute https:// image address.")).toBeVisible();
    await input.fill("https://images.example.com/photo.png");
    await dialog.getByTestId("local-continue").click();
    await expect(dialog).toBeHidden();
    const html = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return (await items[0]!.getType("text/html")).text();
    });
    expect(html).toContain('src="https://images.example.com/photo.png"');
    expect(html).not.toContain("blob:");
  });

  test("the dialog offers the optimized image download", async ({ page }) => {
    await page.getByRole("button", { name: "Download .htm file" }).click();
    const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
    const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: /Download optimized image/ }).click()]);
    expect(download.suggestedFilename()).toBe("photo@2x.png");
    await dialog.getByRole("button", { name: "Cancel" }).last().click();
    await expect(dialog).toBeHidden();
  });
});
