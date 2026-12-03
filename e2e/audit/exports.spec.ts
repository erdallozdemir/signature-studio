/**
 * Final audit — exports, local-image combinations, links, Gmail limit,
 * JSON round trip and clipboard fallbacks. Evidence → audit-artifacts/.
 */
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { jpegWithExif, openApp, openTab, pngWithText, preview } from "../utils";
import {
  IMG_HOST,
  PERSON,
  SOCIAL,
  chooseTemplate,
  exportAction,
  expectCleanExport,
  fillPerson,
  fillSocial,
  hrefs,
  meterCount,
  mockImageHosts,
  readClipboard,
  readClipboardText,
  save,
  srcs,
  upload,
  setImageUrl,
} from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await mockImageHosts(page);
});

/* ------------------------------------------------ local image matrix */

type Source = "local" | "https" | "none";
const COMBOS: [string, Source, Source][] = [
  ["local logo only", "local", "none"],
  ["local photo only", "none", "local"],
  ["two local images", "local", "local"],
  ["local logo + https photo", "local", "https"],
  ["https logo + local photo", "https", "local"],
  ["two https images", "https", "https"],
  ["no images", "none", "none"],
];

async function addImage(page: Page, role: "logo" | "photo", source: Source) {
  if (source === "none") return;
  if (source === "local") {
    const bytes = role === "logo" ? await pngWithText(page, 600, 200, false) : await jpegWithExif(page, 600, 600);
    await upload(page, role, role === "logo" ? "logo.png" : "me.jpg", role === "logo" ? "image/png" : "image/jpeg", bytes);
  } else {
    await setImageUrl(page, role, `${IMG_HOST}/cors/${role}.png`);
  }
  await expect(page.getByTestId(`${role}-thumb`)).toBeVisible();
}

for (const [name, logo, photo] of COMBOS) {
  test(`local-image export: ${name}`, async ({ page }) => {
    await fillPerson(page, { fullName: PERSON.fullName, company: PERSON.company, email: PERSON.email });
    await chooseTemplate(page, "classic");
    await addImage(page, "logo", logo);
    await addImage(page, "photo", photo);
    const locals = [logo, photo].filter((s) => s === "local").length;
    const httpsSrcs = (["logo", "photo"] as const).filter((r) => (r === "logo" ? logo : photo) === "https").map((r) => `${IMG_HOST}/cors/${r}.png`);

    // Preview shows every image (local ones as blob:).
    await expect(preview(page).locator("img")).toHaveCount(locals + httpsSrcs.length);

    // Plain text never needs the dialog.
    await exportAction(page, "Copy plain text");

    for (const button of ["Copy for Gmail", "Copy for Outlook", "Copy HTML source", "Download .htm file"]) {
      const downloading = button === "Download .htm file" ? page.waitForEvent("download") : null;
      await page.getByRole("button", { name: button }).click();
      const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
      if (locals === 0) {
        await expect(dialog).toHaveCount(0);
      } else {
        await expect(dialog).toBeVisible();
        // One optimized download per local image.
        await expect(dialog.getByRole("button", { name: /Download optimized image/ })).toHaveCount(locals);
        await dialog.getByText("Export without local images").click();
        await dialog.getByTestId("local-continue").click();
        await expect(dialog).toBeHidden();
      }
      let html: string;
      if (button === "Download .htm file") {
        const download = await downloading!;
        html = await readFile((await download.path())!, "utf8");
      } else {
        await expect(page.getByTestId("toast").last()).toBeVisible();
        html = button === "Copy HTML source" ? await readClipboardText(page) : (await readClipboard(page)).html!;
      }
      expectCleanExport(html);
      // Only local images are dropped; valid HTTPS images are kept.
      expect(srcs(html).sort()).toEqual(httpsSrcs.sort());
      await save(`exports/local-matrix/${name.replace(/\W+/g, "-")}-${button.replace(/\W+/g, "-")}.html`, html);
    }

    if (locals > 0) {
      // Downloads from the dialog are real image files.
      await page.getByRole("button", { name: "Copy for Gmail" }).click();
      const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
      for (const button of await dialog.getByRole("button", { name: /Download optimized image/ }).all()) {
        const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
        const bytes = await readFile((await download.path())!);
        expect(download.suggestedFilename()).toMatch(/^(logo|photo)@2x\.(png|jpg)$/);
        expect(bytes.length).toBeGreaterThan(100);
      }
      // Providing URLs for the local images puts them in the export.
      await dialog.getByText("Add a public HTTPS link").click();
      const given: string[] = [];
      for (const role of ["logo", "photo"] as const) {
        if ((role === "logo" ? logo : photo) !== "local") continue;
        const url = `https://cdn.company.example/${role}.png`;
        await dialog.getByLabel(`Public image URL for the ${role}`).fill(url);
        given.push(url);
      }
      await dialog.getByTestId("local-continue").click();
      const html = (await readClipboard(page)).html!;
      expectCleanExport(html);
      expect(srcs(html).sort()).toEqual([...httpsSrcs, ...given].sort());
    }
  });
}

/* ------------------------------------------------ social and contact links */

test("social and contact links: valid, invalid, foreign hosts, phones, WhatsApp", async ({ page }) => {
  await fillPerson(page, { fullName: PERSON.fullName });
  await openTab(page, "Social");
  const invalid: [string, string, RegExp][] = [
    ["LinkedIn", "https://evil.example/in/ayse", /platform's own domain|isn't valid/],
    ["GitHub", "javascript:alert(1)", /isn't valid/],
    ["Instagram", "https://instagram.com.evil.example/x", /platform's own domain|isn't valid/],
    ["Facebook", "http://user:pass@facebook.com/x", /isn't valid/],
    ["X", "https://x.com/", /isn't valid/],
    ["YouTube", "data:text/html,hi", /isn't valid/],
    ["WhatsApp", "0532 123 45 67", /international format/],
    ["Telegram", "@ab", /isn't valid/],
    ["Personal website", "ftp://example.com", /valid web address|isn't valid/],
  ];
  for (const [label, value, message] of invalid) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill(value);
    await field.blur();
    await expect(page.getByText(message).first()).toBeVisible();
  }
  await exportAction(page, "Copy HTML source");
  let html = await readClipboardText(page);
  expect(hrefs(html)).toEqual([]); // no invalid link reaches the export

  await fillSocial(page);
  await exportAction(page, "Copy HTML source");
  html = await readClipboardText(page);
  for (const s of Object.values(SOCIAL)) expect(hrefs(html)).toContain(s.href);

  // Phones: international formats, 00 prefix, (0), missing country code.
  await openTab(page, "Details");
  const phones: [string, string | null][] = [
    ["+44 20 7946 0958", "tel:+442079460958"],
    ["0049 30 901820", "tel:+4930901820"],
    ["+90 (0) 212 555 01 23", "tel:+902125550123"],
    ["+1 (415) 555-0132", "tel:+14155550132"],
    ["0212 555 01 23", null],
  ];
  for (const [input, href] of phones) {
    await page.getByLabel("Work phone").fill(input);
    await page.getByLabel("Work phone").blur();
    await exportAction(page, "Copy HTML source");
    html = await readClipboardText(page);
    const tel = hrefs(html).filter((h) => h.startsWith("tel:"));
    if (href) expect(tel).toEqual([href]);
    else {
      expect(tel).toEqual([]);
      expect(html).toContain("0212 555 01 23");
      await expect(page.getByText(/Add the country code/).first()).toBeVisible();
    }
  }
  await page.getByLabel("Email address").fill("not-an-email");
  await page.getByLabel("Email address").blur();
  await expect(page.getByText(/valid email address/).first()).toBeVisible();
  await page.getByLabel("Email address").fill("Ayse.Yilmaz+sig@Example.COM");
  await page.getByLabel("Website").fill("http://example.org/team?a=1&b=2");
  await exportAction(page, "Copy HTML source");
  html = await readClipboardText(page);
  expect(hrefs(html)).toContain("mailto:Ayse.Yilmaz+sig@Example.COM"); // kept as typed; domains are case-insensitive
  expect(hrefs(html).some((h) => h.startsWith("http://example.org/team") || h.startsWith("https://example.org/team"))).toBe(true);
});

/* ------------------------------------------------ Gmail character limit */

test("Gmail meter equals the exported Gmail HTML length: normal, near, over, Turkish, special characters, many links", async ({ page }) => {
  await fillPerson(page);
  await fillSocial(page);
  const verify = async (label: string, level: string) => {
    await exportAction(page, "Copy HTML source");
    const html = await readClipboardText(page);
    const meter = await meterCount(page);
    expect(meter.count, `${label}: meter vs exported HTML`).toBe(html.length);
    expect(meter.level, label).toBe(level);
    await save(`gmail-limit/${label}.html`, html);
    await save(`gmail-limit/${label}.meter.txt`, `${meter.text}\nexported gmail html length: ${html.length}\n`);
    return html;
  };
  await verify("normal", "ok");

  await openTab(page, "Details");
  const notice = page.getByLabel("Confidentiality notice");
  const turkish = "Bu e-posta ve ekleri gizlidir; yalnızca alıcıya özeldir. Yanlışlıkla aldıysanız lütfen göndericiye bildirip silin. Çağrı, ğüşıöç İĞÜŞÖÇ. ";
  await notice.fill(turkish.repeat(9).slice(0, 1200));
  const trHtml = await verify("long-turkish", "ok");
  expect(trHtml).toContain("İĞÜŞÖÇ");

  // Special characters expand when escaped (& → &amp;): push towards the limit.
  await openTab(page, "Details");
  let reached: string | null = null;
  for (const n of [200, 400, 600, 800, 1000, 1200]) {
    await notice.fill(`<&>"'`.repeat(Math.ceil(n / 5)).slice(0, n));
    const meter = await meterCount(page);
    if (meter.level === "near" && !reached) {
      reached = "near";
      await verify("near-limit", "near");
      await openTab(page, "Details");
    }
  }
  await page.getByLabel("Company address").fill("&".repeat(240));
  await page.getByLabel("Tagline").fill("<".repeat(160));
  const over = await meterCount(page);
  if (over.level !== "over") {
    await page.getByLabel("Job title").fill("&".repeat(120));
    await page.getByLabel("Department").fill("&".repeat(120));
  }
  const overHtml = await verify("over-limit", "over");
  expect(overHtml.length).toBeGreaterThan(10_000);
  expect(overHtml).not.toMatch(/<(?!\/?(table|tbody|tr|td|a|img|span|br|strong|em)\b)[a-z]/i); // escaping held
  await expect(page.getByText(/Over Gmail's 10,000-character limit/)).toBeVisible();
  expect(reached, "a near-limit state was reachable").toBe("near");
});

/* ------------------------------------------------ JSON round trip */

test("JSON: export every supported setting, reset the app, import, and get everything back", async ({ page }) => {
  await fillPerson(page);
  await page.getByLabel("Confidentiality notice").fill("Confidential — fictional sample notice.");
  await fillSocial(page);
  await setImageUrl(page, "logo", `${IMG_HOST}/cors/logo.png`);
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 600, 600)); // local: must not be exported
  await expect(page.getByTestId("photo-thumb")).toBeVisible();
  await chooseTemplate(page, "modern");
  await page.getByLabel("Accent color — Hex value").fill("#7c3aed");
  await page.getByLabel("Text color — Hex value").fill("#1e293b");
  await page.getByLabel("Signature font").selectOption("georgia");
  await page.getByLabel("Name size", { exact: true }).fill("24");
  await page.getByLabel("Text size", { exact: true }).fill("14");
  await page.getByLabel("Social icon size", { exact: true }).fill("28");
  await page.getByLabel("Signature labels").selectOption("tr");
  await openTab(page, "Images");
  await page.getByLabel("Logo width").fill("180");
  await page.getByLabel("Photo size").fill("96");
  await page.getByText("Square", { exact: true }).click();

  const exportJson = async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export settings (JSON)" }).click()]);
    return readFile((await download.path())!, "utf8");
  };
  const json = await exportJson();
  await save("json/settings-export.json", json);
  const data = JSON.parse(json);
  expect(data.design).toEqual({
    template: "modern",
    accentColor: "#7c3aed",
    textColor: "#1e293b",
    fontFamily: "georgia",
    nameSize: 24,
    fontSize: 14,
    logoWidth: 180,
    photoSize: 96,
    iconSize: 28,
    photoShape: "square",
    labelLanguage: "tr",
  });
  expect(data.images).toEqual({ logoUrl: `${IMG_HOST}/cors/logo.png` });
  expect(json).not.toMatch(/blob:|data:image|base64|photoUrl/);
  expect(Object.values(data.social)).toEqual(Object.values(SOCIAL).map((s) => s.input));

  // Full reset: a fresh page (draft is off, so nothing survives a reload).
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Full name")).toHaveValue("");

  await page.getByTestId("json-file").setInputFiles({ name: "settings.json", mimeType: "application/json", buffer: Buffer.from(json) });
  await expect(page.getByTestId("toast").last()).toContainText("Settings imported");
  await expect(page.getByTestId("logo-thumb")).toHaveCount(0); // not on the Images tab yet
  const again = JSON.parse(await exportJson());
  delete again.exportedAt;
  delete data.exportedAt;
  expect(again).toEqual(data);
  await openTab(page, "Images");
  await expect(page.getByTestId("logo-thumb")).toHaveAttribute("src", `${IMG_HOST}/cors/logo.png`);
  await expect(page.getByTestId("photo-thumb")).toHaveCount(0); // local photo was never in the file
  await expect(preview(page).getByText("TELEFON").first()).toBeVisible(); // Turkish labels restored
});

test("JSON import rejects broken, oversized, unexpected and prototype-polluting files without side effects", async ({ page }) => {
  await fillPerson(page, { fullName: PERSON.fullName });
  const input = page.getByTestId("json-file");
  const base = { format: "signature-studio/settings", version: 1, details: {}, social: {}, design: {} };
  const cases: [string, string, RegExp][] = [
    ["broken", '{"format": "signature-studio/settings", ', /isn't valid JSON/],
    ["array", "[]", /isn't a Signature Studio settings file/],
    ["future version", JSON.stringify({ ...base, version: 2 }), /unsupported version/],
    ["oversized", JSON.stringify({ ...base, details: { fullName: "x".repeat(70_000) } }), /too large/],
    ["unexpected field", JSON.stringify({ ...base, extra: true }), /invalid or unexpected/],
    ["unexpected nested field", JSON.stringify({ ...base, details: { fullName: "A", isAdmin: true } }), /invalid or unexpected/],
    ["__proto__", '{"format":"signature-studio/settings","version":1,"details":{},"social":{},"design":{},"__proto__":{"polluted":"yes"}}', /invalid or unexpected/],
    ["nested __proto__", '{"format":"signature-studio/settings","version":1,"details":{"__proto__":{"polluted":"yes"}},"social":{},"design":{}}', /invalid or unexpected/],
    ["constructor.prototype", JSON.stringify({ ...base, constructor: { prototype: { polluted: "yes" } } }), /invalid or unexpected/],
    ["too-long value", JSON.stringify({ ...base, details: { fullName: "x".repeat(500) } }), /invalid or unexpected/],
    ["javascript image url", JSON.stringify({ ...base, images: { logoUrl: "javascript:alert(1)" } }), /invalid or unexpected/],
    ["blob image url", JSON.stringify({ ...base, images: { logoUrl: "blob:https://x/1" } }), /invalid or unexpected/],
    ["out-of-range size", JSON.stringify({ ...base, design: { nameSize: 400 } }), /invalid or unexpected/],
    ["css in color", JSON.stringify({ ...base, design: { accentColor: "#000;background:url(x)" } }), /invalid or unexpected/],
  ];
  const outcome: string[] = [];
  for (const [name, body, message] of cases) {
    await input.setInputFiles({ name: `${name}.json`, mimeType: "application/json", buffer: Buffer.from(body) });
    await expect(page.getByTestId("toast").last()).toContainText(message);
    outcome.push(`${name}: rejected — ${(await page.getByTestId("toast").last().textContent())?.trim()}`);
  }
  expect(await page.evaluate(() => ({ a: ({} as Record<string, unknown>).polluted, b: (Object.prototype as Record<string, unknown>).polluted }))).toEqual({ a: undefined, b: undefined });
  await openTab(page, "Details");
  await expect(page.getByLabel("Full name")).toHaveValue(PERSON.fullName);
  await save("security/json-import-rejections.txt", outcome.join("\n") + "\n");
});

/* ------------------------------------------------ clipboard fallbacks */

test("clipboard denied or unsupported: copy-event fallback, then a manual dialog — never a false success", async ({ page, context }) => {
  await fillPerson(page);
  // 1) Clipboard API missing entirely → copy-event fallback carries HTML + text.
  await page.evaluate(() => {
    Object.defineProperty(window, "ClipboardItem", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  });
  await page.getByRole("button", { name: "Copy for Gmail" }).click();
  await expect(page.getByTestId("toast").last()).toContainText("Formatted signature copied");
  // Chromium writes the copy-event data to the real clipboard: read it back through a fresh page.
  const reader = await context.newPage();
  await reader.goto("/");
  const clip = await reader.evaluate(async () => {
    const item = (await navigator.clipboard.read())[0]!;
    return { types: [...item.types], html: await (await item.getType("text/html")).text() };
  });
  expect(clip.types).toEqual(expect.arrayContaining(["text/html", "text/plain"]));
  expect(clip.html).toContain(PERSON.fullName);
  await reader.close();

  // 2) Everything blocked → manual dialog with the content, no success toast.
  await page.evaluate(() => {
    document.execCommand = () => false;
  });
  const copiedToast = page.getByTestId("toast").filter({ hasText: /copied/i });
  await expect(copiedToast).toHaveCount(0, { timeout: 15_000 }); // earlier success toast gone
  for (const [button, kind] of [["Copy for Outlook", "rich"], ["Copy HTML source", "text"], ["Copy plain text", "text"]] as const) {
    await page.getByRole("button", { name: button }).click();
    const dialog = page.getByRole("dialog", { name: "Copy manually" });
    await expect(dialog).toBeVisible();
    await expect(copiedToast).toHaveCount(0);
    if (kind === "rich") await expect(dialog.frameLocator("iframe").getByText(PERSON.fullName)).toBeVisible();
    else await expect(dialog.locator("textarea")).toHaveValue(new RegExp(PERSON.fullName));
    await dialog.getByRole("button", { name: "Close" }).last().click();
    await expect(dialog).toBeHidden();
  }
});
