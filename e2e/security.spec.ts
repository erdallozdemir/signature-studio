/**
 * CSP, sandboxing and network hygiene against the production export.
 */
import { expect, test } from "@playwright/test";
import { fillBasics, jpegWithExif, openApp, openTab, preview } from "./utils";

test("security headers and hash-based script CSP are served", async ({ page, request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-frame-options"]).toBe("DENY");
  const html = await response.text();
  expect(html).toMatch(/<meta http-equiv="Content-Security-Policy" content="script-src 'self' 'sha256-/);
  expect(html).not.toContain("unsafe-eval");
  await page.goto("/");
});

test("no CSP violations or console errors across the main flows, and no third-party requests", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  const errors: string[] = [];
  const foreign: string[] = [];
  page.on("console", (message) => {
    // addInitScript also tries to run inside the sandboxed preview iframe;
    // Chromium blocking it there is the sandbox working, not an app error.
    if (message.type() === "error" && !/^Blocked script execution in 'about:srcdoc'/.test(message.text())) errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (!["127.0.0.1", "localhost"].includes(url.hostname) && url.protocol !== "blob:" && url.protocol !== "data:") foreign.push(req.url());
  });

  await openApp(page);
  await fillBasics(page);
  await openTab(page, "Social");
  await page.getByLabel("GitHub").fill("octocat");
  await expect(preview(page).locator('img[alt="GitHub"]')).toBeVisible(); // local icon in preview
  await openTab(page, "Images");
  await page.getByTestId("photo-file").setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: await jpegWithExif(page) });
  await expect(preview(page).locator('img[src^="blob:"]')).toBeVisible();
  await openTab(page, "Design");
  await page.getByText("Corporate", { exact: true }).click();
  await page.getByText("In an email", { exact: true }).click();
  await page.getByRole("button", { name: /TR/ }).click();

  const fontsOk = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('16px "Instrument Sans"') && [...document.fonts].some((f) => f.family.includes("Instrument") && f.status === "loaded");
  });
  expect(fontsOk).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(errors).toEqual([]);
  expect(foreign).toEqual([]);
});

test("preview iframe cannot run scripts or navigate", async ({ page, context }) => {
  await openApp(page);
  await fillBasics(page);
  const iframe = page.getByTestId("preview-frame");
  await expect(iframe).toHaveAttribute("sandbox", "allow-same-origin");
  expect(await iframe.getAttribute("sandbox")).not.toContain("allow-scripts");

  let popups = 0;
  context.on("page", () => (popups += 1));
  await preview(page).locator('a[href="https://example.com/"]').click();
  await page.waitForTimeout(500);
  expect(popups).toBe(0);
  expect(page.url()).toMatch(/127\.0\.0\.1:\d+\/$/);
  const frameUrl = await iframe.evaluate((el: HTMLIFrameElement) => el.contentWindow?.location.href);
  expect(frameUrl).toBe("about:srcdoc");
});

test("dangerouslySetInnerHTML-style injection is impossible in the app shell", async ({ page }) => {
  await openApp(page);
  await page.getByLabel("Full name").fill("<b id=injected>bold</b>");
  await expect(page.locator("#injected")).toHaveCount(0);
  await expect(preview(page).locator("#injected")).toHaveCount(0);
});
