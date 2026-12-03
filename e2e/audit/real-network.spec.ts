/**
 * Final audit — external HTTPS images against REAL public servers.
 *
 * Opt-in (needs internet):  REAL_NETWORK=1 npx playwright test e2e/audit/real-network.spec.ts --project=chromium
 *
 * The URLs below were checked with curl on 2026-12-03:
 *   - Wikimedia PNG: 200 image/png, Access-Control-Allow-Origin: *   (editable)
 *   - Google logo:   200 image/png, no CORS header                 (display only)
 *   - Wikimedia missing file: 404
 *   - example.com: 200 text/html (not an image)
 *   - *.invalid: never resolves (reserved TLD)
 * Only plain GET requests for these images are made; no form data, no
 * personal data and no referrer are sent. Public files can change or move.
 */
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { inspectImage, openApp, preview } from "../utils";
import { exportAction, expectCleanExport, fillPerson, readClipboardText, save, setImageUrl } from "./helpers";

test.skip(!process.env.REAL_NETWORK, "set REAL_NETWORK=1 to run against real public servers");
test.use({ permissions: ["clipboard-read", "clipboard-write"] });

const CORS_IMAGE = "https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png";
const NO_CORS_IMAGE = "https://www.google.com/images/branding/googlelogo/2x/googlelogo_color_272x92dp.png";
const MISSING = "https://upload.wikimedia.org/wikipedia/commons/0/00/Signature-studio-audit-missing-file.png";
const NOT_AN_IMAGE = "https://example.com/";
const UNREACHABLE = "https://signature-studio-audit.invalid/logo.png";

test("real HTTPS images: CORS, no CORS, 404, non-image, unreachable", async ({ page }) => {
  test.setTimeout(120_000);
  const log: string[] = [];
  const pending: Promise<void>[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.protocol !== "https:") return;
    // allHeaders() = headers actually sent on the wire (not the provisional set).
    pending.push(
      req.allHeaders().then((headers) => {
        log.push(`${req.method()} ${req.url()} | referer: ${headers.referer || "(none)"} | origin: ${headers.origin || "(none)"}`);
      }).catch(() => undefined),
    );
  });
  page.on("response", (res) => {
    if (res.url().startsWith("https://")) log.push(`  → ${res.status()} ${res.headers()["content-type"] ?? ""} acao=${res.headers()["access-control-allow-origin"] ?? "(none)"}`);
  });
  const results: string[] = [];
  const slot = page.getByTestId("slot-logo");

  await openApp(page);
  await fillPerson(page, { fullName: "Deniz Kaya", company: "Örnek Teknoloji" });

  // 1) CORS-enabled real image: shown, editable, exported as-is.
  await setImageUrl(page, "logo", CORS_IMAGE);
  await expect(page.getByTestId("logo-thumb")).toHaveAttribute("src", CORS_IMAGE, { timeout: 30_000 });
  await expect(slot.getByRole("button", { name: "Edit a copy" })).toBeVisible();
  await expect(preview(page).locator(`img[src="${CORS_IMAGE}"]`)).toBeVisible({ timeout: 30_000 });
  const loaded = await preview(page).locator(`img[src="${CORS_IMAGE}"]`).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(loaded).toBe(true);
  await exportAction(page, "Copy HTML source");
  let html = await readClipboardText(page);
  expect(html).toContain(`src="${CORS_IMAGE}"`);
  expectCleanExport(html);
  await save("real-network/cors-image-export.html", html);
  results.push(`PASS  CORS image (Wikimedia): shown in app + preview, editable, exported with its https URL`);

  // Editable copy → local, optimized, downloadable.
  await slot.getByRole("button", { name: "Edit a copy" }).click();
  await expect(slot.getByText("Local file")).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), slot.getByRole("button", { name: "Download optimized image" }).click()]);
  const bytes = await readFile((await download.path())!);
  const info = await inspectImage(page, bytes);
  expect(info.width).toBe(240); // 2 × default 120 px logo width
  await save("real-network/wikimedia-logo@2x.png", bytes);
  results.push(`PASS  CORS image → local copy: optimized PNG ${info.width}×${info.height} downloaded and decoded`);
  await slot.getByRole("button", { name: "Remove" }).click();

  // 2) Real image without CORS: shown, not editable, still exportable by URL.
  await setImageUrl(page, "logo", NO_CORS_IMAGE);
  await expect(page.getByTestId("logo-thumb")).toHaveAttribute("src", NO_CORS_IMAGE, { timeout: 30_000 });
  await expect(slot.getByText("doesn't allow editing (CORS)")).toBeVisible();
  await expect(slot.getByRole("button", { name: "Edit a copy" })).toHaveCount(0);
  await expect(preview(page).locator(`img[src="${NO_CORS_IMAGE}"]`)).toBeVisible({ timeout: 30_000 });
  await exportAction(page, "Copy HTML source");
  html = await readClipboardText(page);
  expect(html).toContain(`src="${NO_CORS_IMAGE}"`);
  results.push(`PASS  No-CORS image (Google logo): shown, CORS notice, not editable, exported with its https URL`);

  // 3–5) Failures keep the working image and explain the problem.
  for (const [name, url] of [["404", MISSING], ["not an image (HTML page)", NOT_AN_IMAGE], ["unreachable host", UNREACHABLE]] as const) {
    await setImageUrl(page, "logo", url);
    await expect(slot.getByRole("alert")).toContainText("couldn't be loaded", { timeout: 30_000 });
    await expect(page.getByTestId("logo-thumb")).toHaveAttribute("src", NO_CORS_IMAGE);
    results.push(`PASS  ${name}: clear error shown, app kept working, previous image kept`);
  }

  // Privacy: image requests carry no referrer.
  await Promise.all(pending);
  const imageRequests = log.filter((l) => l.startsWith("GET https://") && !l.includes("127.0.0.1"));
  expect(imageRequests.length).toBeGreaterThan(0);
  for (const line of imageRequests) expect(line, line).toContain("referer: (none)");
  results.push(`PASS  ${imageRequests.length} real image requests, none sent a Referer header`);

  await save("real-network/results.txt", `Real external image test — ${new Date().toISOString()}\n\n${results.join("\n")}\n`);
  await save("real-network/network-log.txt", log.join("\n") + "\n");
  await page.screenshot({ path: "audit-artifacts/real-network/final-state.png" });
});
