/**
 * Captures the README screenshots and the Open Graph image (public/og-image.png)
 * from the production build.
 *
 *   npm run build && npm run start   (in another terminal, port 4173)
 *   npm run screenshots
 *
 * Uses the built-in sample data (example.com addresses), never real details.
 */
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:4173/";
const OUT = new URL("../docs/screenshots/", import.meta.url);
const PUBLIC = new URL("../public/", import.meta.url);
await mkdir(OUT, { recursive: true });

const shots = [
  { name: "desktop-light", theme: "light", width: 1440, height: 900 },
  { name: "desktop-dark", theme: "dark", width: 1440, height: 900 },
  { name: "mobile-light", theme: "light", width: 390, height: 844 },
  { name: "mobile-dark", theme: "dark", width: 390, height: 844 },
  { name: "og-image", theme: "light", width: 1200, height: 630, dir: PUBLIC },
];

const browser = await chromium.launch();
try {
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height }, colorScheme: shot.theme, deviceScaleFactor: 1 });
    await page.goto(BASE);
    await page.locator('html[data-ready="true"]').waitFor();
    if (shot.width < 1024) await page.getByText("Preview & export", { exact: true }).click();
    await page.getByRole("button", { name: /sample/i }).filter({ visible: true }).first().click();
    if (shot.width >= 1024) {
      await page.getByRole("tab", { name: "Design" }).click();
      await page.getByText("Modern", { exact: true }).click();
    }
    await page.waitForTimeout(800); // let the preview iframe and meter settle
    await page.screenshot({ path: fileURLToPath(new URL(`${shot.name}.png`, shot.dir ?? OUT)) });
    await page.close();
    console.log(`saved ${shot.dir ? "public" : "docs/screenshots"}/${shot.name}.png`);
  }
} finally {
  await browser.close();
}
