/**
 * Final audit — security, privacy/network, CSP and headers, i18n,
 * theme/language persistence and draft storage. Evidence → audit-artifacts/.
 */
import { expect, test, type Page } from "@playwright/test";
import { en } from "../../src/i18n/en";
import { tr } from "../../src/i18n/tr";
import { jpegWithExif, openApp, openTab, pngWithText, preview } from "../utils";
import { IMG_HOST, PERSON, chooseTemplate, exportAction, fillPerson, fillSocial, mockImageHosts, readClipboardText, save, upload, setImageUrl } from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

const XSS = [
  `<script>alert(1)</script>`,
  `<img src=x onerror=alert(2)>`,
  `"><svg onload=alert(3)>`,
  `' onmouseover='alert(4)`,
  `</td></tr></table><iframe src=javascript:alert(5)>`,
  `{{constructor.constructor('alert(6)')()}}`,
  `<style>*{background:url(https://evil.example/x)}</style>`,
];

test("XSS, HTML and attribute injection in every text field stay inert in app, preview and exports", async ({ page }) => {
  let dialogs = 0;
  page.on("dialog", (d) => {
    dialogs += 1;
    void d.dismiss();
  });
  await openApp(page);
  const fields = ["Full name", "Job title", "Department", "Company address", "Tagline", "Confidentiality notice"];
  for (const [i, label] of fields.entries()) await page.getByLabel(label).fill(XSS[i % XSS.length]!.slice(0, 115));
  await page.getByLabel("Company", { exact: true }).fill(XSS[6]!.slice(0, 115));
  await page.getByLabel("Website").fill(`https://example.com/" onmouseover="alert(7)`);
  await page.getByLabel("Email address").fill(`a@b.co" onclick="alert(8)`);
  await openTab(page, "Social");
  await page.getByLabel("GitHub", { exact: true }).fill("javascript:alert(9)");
  await page.getByLabel("Personal website", { exact: true }).fill("JaVaScRiPt:alert(10)");

  const frame = preview(page);
  await expect(frame.getByText("<script>alert(1)</script>")).toBeVisible();
  await expect(frame.locator("body").locator("script, svg, iframe, style, img[src='x'], [onerror], [onload], [onmouseover], [onclick]")).toHaveCount(0);
  await expect(page.locator("main").locator("script, svg[onload], iframe:not([data-testid=preview-frame])")).toHaveCount(0);

  const outputs: string[] = [];
  for (const button of ["Copy HTML source", "Copy plain text"]) {
    await exportAction(page, button);
    outputs.push(await readClipboardText(page));
  }
  const [html, text] = outputs as [string, string];
  // Hostile text appears escaped as text, so check the parsed structure, not substrings.
  const structure = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "text/html");
    const allowed = new Set(["TABLE", "TBODY", "TR", "TD", "A", "IMG", "SPAN", "BR", "STRONG", "EM"]);
    const bad: string[] = [];
    doc.body.querySelectorAll("*").forEach((el) => {
      if (!allowed.has(el.tagName)) bad.push(`tag ${el.tagName}`);
      for (const attr of el.attributes) {
        if (/^on/i.test(attr.name) || attr.name === "class") bad.push(`attr ${attr.name}`);
        if ((attr.name === "href" || attr.name === "src") && !/^(https:|http:|mailto:|tel:\+)/.test(attr.value)) bad.push(`url ${attr.value}`);
        if (attr.name === "style" && /url\(|expression|javascript/i.test(attr.value)) bad.push(`style ${attr.value}`);
      }
    });
    return { bad, text: doc.body.textContent ?? "" };
  }, html);
  expect(structure.bad).toEqual([]);
  expect(structure.text).toContain("<script>alert(1)</script>");
  expect(html).not.toMatch(/<(script|svg|iframe|style)/i);
  expect(html).not.toContain("evil.example\"");
  expect(html).not.toMatch(/href="[^"]*(javascript|onmouseover)/i);
  expect(text).toContain("<script>alert(1)</script>"); // plain text keeps the literal characters
  expect(dialogs).toBe(0);
  await save("security/xss-export.html", html);
});

test("malicious and invalid image files are rejected with clear messages", async ({ page }) => {
  await openApp(page);
  const png = await pngWithText(page, 300, 100, false);
  const hugeHeader = Buffer.from(png);
  hugeHeader.writeUInt32BE(9000, 16); // IHDR width
  hugeHeader.writeUInt32BE(9000, 20); // IHDR height
  const megapixels = Buffer.from(png);
  megapixels.writeUInt32BE(7000, 16);
  megapixels.writeUInt32BE(7000, 20); // 49 MP > 40 MP
  const cases: [string, string, string, Buffer, RegExp][] = [
    ["svg", "logo.svg", "image/svg+xml", Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>`), /SVG files are not accepted/],
    ["svg disguised as png", "logo.png", "image/png", Buffer.from(`<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>`), /SVG files are not accepted/],
    ["html disguised as jpg", "photo.jpg", "image/jpeg", Buffer.from("<html><script>alert(1)</script></html>"), /Unsupported file/],
    ["exe disguised as png", "logo.png", "image/png", Buffer.from("MZ\x90\x00\x03\x00\x00\x00binary"), /Unsupported file/],
    ["empty", "logo.png", "image/png", Buffer.alloc(0), /The file is empty/],
    ["truncated png", "logo.png", "image/png", png.subarray(0, 60), /damaged|couldn't be decoded/],
    ["over 10 MB", "big.png", "image/png", Buffer.concat([png, Buffer.alloc(10 * 1024 * 1024 + 1)]), /larger than 10 MB/],
    ["9000 px sides", "wide.png", "image/png", hugeHeader, /too large/],
    ["49 megapixels", "mp.png", "image/png", megapixels, /too large/],
  ];
  const log: string[] = [];
  for (const [name, file, mime, buffer, message] of cases) {
    await upload(page, "logo", file, mime, buffer);
    const alert = page.getByTestId("slot-logo").getByRole("alert");
    await expect(alert, name).toContainText(message);
    await expect(page.getByTestId("logo-thumb")).toHaveCount(0);
    log.push(`${name}: ${(await alert.textContent())?.trim()}`);
  }
  // The app still works afterwards.
  await upload(page, "logo", "ok.png", "image/png", png);
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  await save("security/image-rejections.txt", log.join("\n") + "\n");
});

test("network: personal data and local images never leave the browser; only user-added image hosts are contacted", async ({ page }) => {
  const external: string[] = [];
  const imageHost: string[] = [];
  const nonGet: string[] = [];
  const all: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    all.push(`${req.method()} ${req.url().slice(0, 120)}`);
    if (req.method() !== "GET") nonGet.push(`${req.method()} ${req.url()}`);
    if (["blob:", "data:"].includes(url.protocol) || url.hostname === "127.0.0.1") return;
    if (url.origin === IMG_HOST) imageHost.push(req.url());
    else external.push(req.url());
  });
  await openApp(page);
  await mockImageHosts(page);
  await fillPerson(page);
  await fillSocial(page);
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page));
  await setImageUrl(page, "logo", `${IMG_HOST}/cors/logo.png`);
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  for (const button of ["Copy for Gmail", "Copy for Outlook", "Copy HTML source", "Copy plain text"]) {
    await page.getByRole("button", { name: button }).click();
    const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
    if (await dialog.isVisible().catch(() => false)) {
      await dialog.getByText("Export without local images").click();
      await dialog.getByTestId("local-continue").click();
    }
  }
  await page.getByRole("button", { name: "Export settings (JSON)" }).click();
  await page.getByRole("button", { name: /TR/ }).click();
  await page.getByRole("button", { name: /Switch to (dark|light) theme|temaya geç/i }).click();
  await page.waitForTimeout(500);

  expect(nonGet, "no uploads/posts of any kind").toEqual([]);
  expect(external, "no third-party requests").toEqual([]);
  expect(imageHost.every((u) => u.startsWith(`${IMG_HOST}/cors/logo.png`))).toBe(true);
  const personal = [PERSON.fullName, "ayse", "905321234567", "Örnek", encodeURIComponent(PERSON.fullName)];
  for (const entry of all) for (const p of personal) expect(entry.toLowerCase(), entry).not.toContain(p.toLowerCase());
  await save(
    "security/network-log.txt",
    [`# ${all.length} requests during a full session`, `# user-added image host requests (expected): ${imageHost.length}`, `# third-party requests: ${external.length}`, `# non-GET requests: ${nonGet.length}`, "", ...all].join("\n") + "\n",
  );
});

test("production headers and CSP: served correctly and no violations across flows", async ({ page, request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  const body = await response.text();
  const meta = body.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  for (const [name, expected] of Object.entries({
    "content-security-policy": /default-src 'self'.*object-src 'none'.*frame-ancestors 'none'/,
    "x-content-type-options": /^nosniff$/,
    "x-frame-options": /^DENY$/,
    "referrer-policy": /^no-referrer$/,
    "cross-origin-opener-policy": /same-origin/,
    "permissions-policy": /camera=\(\)/,
  })) expect(headers[name], name).toMatch(expected);
  expect(meta).toMatch(/^script-src 'self'( 'sha256-[A-Za-z0-9+/=]+')+; object-src 'none'; base-uri 'self'$/);
  expect(body).not.toContain("unsafe-eval");
  const icon = await request.get("/icons/social/github.png");
  expect(icon.headers()["cross-origin-resource-policy"]).toBe("cross-origin");
  expect(icon.headers()["content-type"]).toBe("image/png");
  const traversal = await request.get("/..%2f..%2fpackage.json");
  expect(traversal.status()).toBeGreaterThanOrEqual(400);
  await save(
    "security/headers.txt",
    `GET / → ${response.status()}\n${Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nmeta CSP: ${meta}\n\nGET /..%2f..%2fpackage.json → ${traversal.status()}\n`,
  );

  // Inline script injection is blocked by the hash CSP.
  await page.addInitScript(() => {
    (window as unknown as { __v: string[] }).__v = [];
    document.addEventListener("securitypolicyviolation", (e) => (window as unknown as { __v: string[] }).__v.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await openApp(page);
  await fillPerson(page);
  await fillSocial(page);
  await upload(page, "logo", "logo.png", "image/png", await pngWithText(page, 600, 200, false));
  await openTab(page, "Design");
  await chooseTemplate(page, "modern");
  expect(await page.evaluate(() => (window as unknown as { __v: string[] }).__v)).toEqual([]);
  const blocked = await page.evaluate(() => {
    const s = document.createElement("script");
    s.textContent = "window.__injected = true";
    document.body.appendChild(s);
    return (window as unknown as { __injected?: boolean }).__injected === true;
  });
  expect(blocked).toBe(false);
  expect((await page.evaluate(() => (window as unknown as { __v: string[] }).__v)).some((v) => v.startsWith("script-src"))).toBe(true);
});

/* ------------------------------------------------ i18n */

function flatten(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof obj === "string") out[prefix] = obj;
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) Object.assign(out, flatten(v, prefix ? `${prefix}.${k}` : k));
  return out;
}

async function visibleText(page: Page) {
  return page.evaluate(() => {
    const parts: string[] = [document.body.innerText];
    document.querySelectorAll("[aria-label],[placeholder],[title]").forEach((el) => {
      for (const a of ["aria-label", "placeholder", "title"]) {
        const v = el.getAttribute(a);
        if (v) parts.push(v);
      }
    });
    document.querySelectorAll("iframe").forEach((f) => parts.push(f.contentDocument?.body?.innerText ?? ""));
    return parts.join("\n");
  });
}

test("Turkish UI has no untranslated English strings, broken characters or overflow; error messages are translated", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openApp(page);
  await page.getByRole("button", { name: /TR/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  const enFlat = flatten(en);
  const trFlat = flatten(tr);
  expect(Object.keys(trFlat).sort()).toEqual(Object.keys(enFlat).sort());
  // English strings that differ from their Turkish counterpart and are long enough to be unambiguous.
  const english = Object.entries(enFlat)
    .filter(([k, v]) => v !== trFlat[k] && v.replace(/\{\w+\}/g, "").trim().length >= 6 && !/^https?:|@|^\+/.test(v))
    .map(([, v]) => v.split(/\{\w+\}/)[0]!.trim())
    .filter((v) => v.length >= 6 && !"Signature Studio".includes(v)); // the brand wordmark is not translated

  const seen = new Set<string>();
  const check = async (where: string) => {
    const text = await visibleText(page);
    for (const s of english) if (text.includes(s)) seen.add(`${where}: "${s}"`);
    expect(text, where).not.toMatch(/�|Ã|Ä±|Å|undefined|\[object Object\]|\{\w+\}/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${where} overflow`).toBeLessThanOrEqual(0);
  };
  await check("details");
  // Trigger validation messages.
  await page.getByLabel("İş telefonu").fill("0212 555 01 23");
  await page.getByLabel("İş telefonu").blur();
  await page.getByLabel("E-posta adresi").fill("yanlış");
  await page.getByLabel("E-posta adresi").blur();
  await check("details+errors");
  for (const tab of ["Görseller", "Sosyal", "Tasarım"]) {
    await page.getByRole("tab", { name: tab }).click();
    await check(tab);
  }
  await page.getByRole("tab", { name: "Görseller" }).click();
  await page.getByTestId("logo-file").setInputFiles({ name: "x.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>") });
  await expect(page.getByTestId("slot-logo").getByRole("alert")).toContainText("SVG");
  await check("image error");
  await page.getByText("Önizleme ve dışa aktarma", { exact: true }).click();
  await check("preview");
  await page.getByTestId("json-file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{oops") });
  await expect(page.getByTestId("toast").last()).toBeVisible();
  await check("json error toast");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    document.execCommand = () => false;
  });
  await page.getByRole("button", { name: "Düz metin kopyala" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await check("manual copy dialog");
  await page.screenshot({ path: "audit-artifacts/i18n/tr-375-dialog.png" });
  await save("i18n/untranslated-in-tr.txt", seen.size ? [...seen].join("\n") + "\n" : "none found\n");
  expect([...seen]).toEqual([]);
});

test("theme and language switches keep user data; preferences persist across reloads; drafts are opt-in", async ({ page }) => {
  await openApp(page);
  expect(await page.evaluate(() => localStorage.getItem("signature-studio:draft"))).toBeNull();
  await expect(page.getByLabel("Save draft on this device")).not.toBeChecked();
  await fillPerson(page);
  await openTab(page, "Design");
  await chooseTemplate(page, "minimal");

  const theme = page.locator("html");
  const before = await theme.getAttribute("data-theme");
  await page.getByRole("button", { name: /Switch to (dark|light) theme/ }).click();
  await page.getByRole("button", { name: /TR/ }).click();
  const after = await theme.getAttribute("data-theme");
  expect(after).not.toBe(before);
  await openTab(page, "Bilgiler");
  await expect(page.getByLabel("Ad soyad")).toHaveValue(PERSON.fullName);
  await expect(preview(page).getByText(PERSON.company)).toBeVisible();
  await page.getByRole("button", { name: /EN/ }).click();
  await page.getByRole("button", { name: /Switch to (dark|light) theme/ }).click();
  await page.getByRole("button", { name: /Switch to (dark|light) theme/ }).click();
  await expect(page.getByLabel("Full name")).toHaveValue(PERSON.fullName);
  await openTab(page, "Design");
  await expect(page.locator("input[name=template][value=minimal]")).toBeChecked();

  // Preferences persist; personal data does not (draft off).
  await page.getByRole("button", { name: /TR/ }).click();
  await page.reload();
  await expect(theme).toHaveAttribute("data-ready", "true");
  await expect(theme).toHaveAttribute("lang", "tr");
  await expect(theme).toHaveAttribute("data-theme", after!);
  await expect(page.getByLabel("Ad soyad")).toHaveValue("");
  const prefs = await page.evaluate(() => localStorage.getItem("signature-studio:prefs"));
  expect(prefs).not.toContain("Ayşe");

  // Draft: save → restore → disable (deletes) → re-enable → delete.
  await page.getByRole("button", { name: /EN/ }).click();
  await fillPerson(page, { fullName: PERSON.fullName, email: PERSON.email });
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page));
  await page.getByLabel("Save draft on this device").check();
  await expect(page.getByTestId("toast").last()).toContainText("Draft saving is on");
  await openTab(page, "Details");
  await page.getByLabel("Tagline").fill("Draft tagline");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("signature-studio:draft") ?? "")).toContain("Draft tagline");
  const stored = (await page.evaluate(() => localStorage.getItem("signature-studio:draft")))!;
  expect(stored).not.toMatch(/blob:|data:|base64|photoUrl/);
  await page.reload();
  await expect(theme).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Full name")).toHaveValue(PERSON.fullName);
  await expect(page.getByLabel("Tagline")).toHaveValue("Draft tagline");
  await expect(page.getByLabel("Save draft on this device")).toBeChecked();
  await openTab(page, "Images");
  await expect(page.getByTestId("photo-thumb")).toHaveCount(0); // local images are never stored

  await page.getByLabel("Save draft on this device").uncheck();
  await expect(page.getByTestId("toast").last()).toContainText("Draft saving is off");
  expect(await page.evaluate(() => localStorage.getItem("signature-studio:draft"))).toBeNull();
  await openTab(page, "Details");
  await page.getByLabel("Tagline").fill("Not saved");
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => localStorage.getItem("signature-studio:draft"))).toBeNull();
  await page.reload();
  await expect(theme).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Full name")).toHaveValue("");

  await fillPerson(page, { fullName: "Temp Person" });
  await page.getByLabel("Save draft on this device").check();
  await page.getByRole("button", { name: "Delete saved data" }).click();
  await expect(page.getByTestId("toast").last()).toContainText("Saved draft deleted");
  await expect(page.getByLabel("Save draft on this device")).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("signature-studio:draft"))).toBeNull();

  // A corrupted draft is discarded instead of breaking the app.
  await page.evaluate(() => localStorage.setItem("signature-studio:draft", '{"format":"signature-studio/settings","version":1,"details":{"fullName":"<x>","evil":1}}'));
  await page.reload();
  await expect(theme).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Full name")).toHaveValue("");
  expect(await page.evaluate(() => localStorage.getItem("signature-studio:draft"))).toBeNull();
});
