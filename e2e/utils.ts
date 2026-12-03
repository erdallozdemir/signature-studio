import { expect, type Page } from "@playwright/test";

export const SECRET_MARKER = "SIGSTUDIO_SECRET_GPS_MARKER";

export async function openApp(page: Page) {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
}

export async function openTab(page: Page, name: string) {
  await page.getByRole("tab", { name }).click();
}

export function preview(page: Page) {
  return page.frameLocator('[data-testid="preview-frame"]');
}

export async function fillBasics(page: Page) {
  await page.getByLabel("Full name").fill("Ayşe Yılmaz");
  await page.getByLabel("Job title").fill("Head of Design");
  await page.getByLabel("Company", { exact: true }).fill("Örnek Teknoloji");
  await page.getByLabel("Work phone").fill("+90 212 555 01 23");
  await page.getByLabel("Email address").fill("ayse@example.com");
  await page.getByLabel("Website").fill("example.com");
}

const be16 = (n: number) => [(n >> 8) & 255, n & 255];
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** A minimal but valid EXIF APP1 segment with a GPS IFD and a marker string. */
function exifSegment(): number[] {
  const tiff = [
    ...ascii("MM"), 0, 42, ...be32(8),
    // IFD0: one entry → GPSInfo pointer (0x8825) at offset 26
    ...be16(1), ...be16(0x8825), ...be16(4), ...be32(1), ...be32(26), ...be32(0),
    // GPS IFD: GPSLatitudeRef = "N"
    ...be16(1), ...be16(0x0001), ...be16(2), ...be32(2), ...ascii("N"), 0, 0, 0, ...be32(0),
    ...ascii(SECRET_MARKER),
  ];
  const payload = [...ascii("Exif"), 0, 0, ...tiff];
  return [0xff, 0xe1, ...be16(payload.length + 2), ...payload];
}

function crc32(bytes: number[]): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Render an image in the browser and return its encoded bytes. */
async function renderInBrowser(page: Page, type: "image/jpeg" | "image/png" | "image/webp", width: number, height: number, transparent = false) {
  const data = await page.evaluate(
    async ({ type, width, height, transparent }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      if (!transparent) {
        ctx.fillStyle = "#e6d5b8";
        ctx.fillRect(0, 0, width, height);
      }
      ctx.fillStyle = transparent ? "#111111" : "#1b4332";
      ctx.fillRect(width * 0.2, height * 0.2, width * 0.6, height * 0.6);
      ctx.fillStyle = transparent ? "#2b2b2b" : "#c1121f";
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.min(width, height) / 5, 0, Math.PI * 2);
      ctx.fill();
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), type, 0.92));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    },
    { type, width, height, transparent },
  );
  return data;
}

export async function jpegWithExif(page: Page, width = 900, height = 600): Promise<Buffer> {
  const jpeg = await renderInBrowser(page, "image/jpeg", width, height);
  // Insert APP1 right after SOI (FF D8).
  return Buffer.from([...jpeg.slice(0, 2), ...exifSegment(), ...jpeg.slice(2)]);
}

export async function pngWithText(page: Page, width = 600, height = 200, transparent = true): Promise<Buffer> {
  const png = await renderInBrowser(page, "image/png", width, height, transparent);
  const data = [...ascii("Comment"), 0, ...ascii(SECRET_MARKER)];
  const typeAndData = [...ascii("tEXt"), ...data];
  const chunk = [...be32(data.length), ...typeAndData, ...be32(crc32(typeAndData))];
  // After the 8-byte signature and the 25-byte IHDR chunk.
  return Buffer.from([...png.slice(0, 33), ...chunk, ...png.slice(33)]);
}

export async function webp(page: Page, width = 400, height = 400): Promise<Buffer> {
  return Buffer.from(await renderInBrowser(page, "image/webp", width, height));
}

/** Decode image bytes in the browser: dimensions + alpha of the top-left corner pixel. */
export async function inspectImage(page: Page, bytes: Buffer) {
  return page.evaluate(async (data) => {
    const blob = new Blob([new Uint8Array(data)]);
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    const corner = ctx.getImageData(1, 1, 1, 1).data;
    const center = ctx.getImageData(Math.floor(bitmap.width / 2), Math.floor(bitmap.height / 2), 1, 1).data;
    return { width: bitmap.width, height: bitmap.height, cornerAlpha: corner[3], centerAlpha: center[3] };
  }, Array.from(bytes));
}
