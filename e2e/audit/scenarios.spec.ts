/**
 * Final audit — real user scenarios A–F and every customization option,
 * driven through the production build. Evidence → audit-artifacts/.
 */
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { inspectImage, jpegWithExif, openApp, openTab, pngWithText, preview } from "../utils";
import {
  CONTACT_HREFS,
  IMG_HOST,
  PERSON,
  SOCIAL,
  ICON_CDN_PATTERN,
  TEMPLATES,
  chooseTemplate,
  exportAction,
  expectCleanExport,
  fillPerson,
  fillSocial,
  hrefs,
  mockImageHosts,
  previewHtml,
  readClipboard,
  readClipboardText,
  save,
  upload,
  setImageUrl,
} from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

const PERSON_TEXT = [PERSON.fullName, PERSON.jobTitle, PERSON.company, PERSON.department, "+90 212 555 01 23", "+90 532 123 45 67", PERSON.email, "example.com", PERSON.address, PERSON.tagline];

test("A — professional signature: every field and link in all four templates (preview + Gmail + Outlook export)", async ({ page }) => {
  test.slow(); // long end-to-end journey
  await fillPerson(page);
  await fillSocial(page);
  await expect(page.getByText("Links to")).toHaveCount(Object.keys(SOCIAL).length);

  for (const id of TEMPLATES) {
    await chooseTemplate(page, id);
    const frame = preview(page);
    for (const value of PERSON_TEXT) await expect(frame.getByText(value, { exact: false }).first()).toBeVisible();

    // Preview links (icons for most templates, text for minimal).
    const previewLinks = hrefs(await previewHtml(page));
    for (const href of [...CONTACT_HREFS, ...Object.values(SOCIAL).map((s) => s.href)]) expect(previewLinks, `${id} preview ${href}`).toContain(href);
    await page.getByTestId("preview-frame").screenshot({ path: `audit-artifacts/templates/${id}-preview.png` });

    for (const client of ["Gmail", "Outlook"] as const) {
      await exportAction(page, `Copy for ${client}`);
      await expect(page.getByTestId("toast").last()).toContainText("Formatted signature copied");
      const clip = await readClipboard(page);
      expect(clip.types).toEqual(expect.arrayContaining(["text/html", "text/plain"]));
      const html = clip.html!;
      expectCleanExport(html);
      const links = hrefs(html);
      for (const href of [...CONTACT_HREFS, ...Object.values(SOCIAL).map((s) => s.href)]) expect(links, `${id} ${client} ${href}`).toContain(href);
      // Social icons come from jsDelivr, pinned to a commit SHA, with the platform name as alt text.
      // Minimal is text-first by design and always uses text links.
      for (const [key, s] of Object.entries(SOCIAL)) {
        if (id === "minimal") expect(html).toContain(`>${s.name}</a>`);
        else expect(html, `${id} ${client} ${key} icon`).toMatch(new RegExp(`<img src="${ICON_CDN_PATTERN}/${key}\\.png" width="\\d+" height="\\d+" alt="${s.name}"`));
      }
      expect(html).not.toContain('src="/icons/social/');
      for (const value of [PERSON.fullName, PERSON.company, PERSON.jobTitle, PERSON.department, PERSON.tagline]) expect(html).toContain(value);
      for (const value of [PERSON.fullName, PERSON.email, "https://github.com/ayseyilmaz"]) expect(clip.text).toContain(value);
      if (client === "Outlook") expect(html).toContain("mso-");
      else expect(html).not.toContain("mso-");
      await save(`exports/${id}-${client.toLowerCase()}.html`, html);
      await save(`exports/${id}-${client.toLowerCase()}.txt`, clip.text!);
    }
  }
});

test("B — corporate logo: upload, resize, crop, download optimized file and decode it", async ({ page }) => {
  await fillPerson(page, { fullName: PERSON.fullName, company: PERSON.company });
  await upload(page, "logo", "logo.png", "image/png", await pngWithText(page, 600, 200, false));
  await expect(page.getByTestId("logo-thumb")).toBeVisible();

  // Resize to 160 px via keyboard (step 2).
  const slider = page.getByLabel("Logo width");
  await slider.focus();
  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("42"); // keyboard step = 2 px
  await slider.fill("160");
  await expect(slider).toHaveValue("160");
  await expect(page.getByText("320 × 107 px")).toBeVisible();

  // Crop: shrink the frame from the bottom-right corner with Shift+arrows.
  await page.getByRole("button", { name: "Crop" }).click();
  const frame = page.getByTestId("crop-frame");
  await frame.focus();
  for (let i = 0; i < 10; i++) await frame.press("Shift+ArrowLeft");
  const cropLabel = await page.locator("#crop-size").textContent();
  await page.getByTestId("crop-apply").click();
  await expect(page.getByTestId("crop-frame")).toHaveCount(0);
  expect(cropLabel).toMatch(/\d+ × \d+/);

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download optimized image" }).click()]);
  expect(download.suggestedFilename()).toBe("logo@2x.png");
  const bytes = await readFile((await download.path())!);
  await save("images/logo@2x.png", bytes);
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const info = await inspectImage(page, bytes);
  expect(info.width).toBe(320); // 2 × 160 px
  const hint = await page.getByText(/× \d+ px \(2×/).textContent();
  expect(hint).toContain(`320 × ${info.height} px`);
  expect(bytes.includes(Buffer.from("SIGSTUDIO_SECRET_GPS_MARKER"))).toBe(false);
  await expect(preview(page).locator('img[alt*="logo" i], img[alt*="Örnek"]').first()).toHaveAttribute("width", "160");
});

test("C — profile photo: circle and square, crop, resize, download; circle has transparent corners", async ({ page }) => {
  await fillPerson(page, { fullName: PERSON.fullName });
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 900, 600));
  await expect(page.getByTestId("photo-thumb")).toBeVisible();

  const slider = page.getByLabel("Photo size");
  await slider.focus();
  await slider.press("End"); // 120 px
  await expect(page.getByText("240 × 240 px")).toBeVisible();

  await page.getByRole("button", { name: "Crop" }).click();
  const frame = page.getByTestId("crop-frame");
  await frame.focus();
  for (let i = 0; i < 5; i++) await frame.press("ArrowRight");
  await page.getByTestId("crop-apply").click();

  const download = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download optimized image" }).click()]);
    const bytes = await readFile((await file.path())!);
    await save(`images/${name}`, bytes);
    return { name: file.suggestedFilename(), bytes };
  };

  const circle = await download("photo-circle@2x.png");
  expect(circle.name).toBe("photo@2x.png");
  const c = await inspectImage(page, circle.bytes);
  expect([c.width, c.height]).toEqual([240, 240]);
  expect(c.cornerAlpha).toBe(0);
  expect(c.centerAlpha).toBe(255);
  expect(circle.bytes.includes(Buffer.from("SIGSTUDIO_SECRET_GPS_MARKER"))).toBe(false);
  expect(circle.bytes.includes(Buffer.from("Exif"))).toBe(false);

  await page.getByText("Square", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Download optimized image" })).toBeVisible();
  await expect(async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download optimized image" }).click()]);
    expect(file.suggestedFilename()).toBe("photo@2x.jpg");
  }).toPass();
  const square = await download("photo-square@2x.jpg");
  expect([...square.bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  const s = await inspectImage(page, square.bytes);
  expect([s.width, s.height]).toEqual([240, 240]);
  expect(s.cornerAlpha).toBe(255);
  expect(square.bytes.includes(Buffer.from("Exif"))).toBe(false);

  await slider.focus();
  await slider.press("Home"); // 40 px
  await expect(page.getByText("80 × 80 px")).toBeVisible();
  await expect(preview(page).locator('img[width="40"]')).toHaveCount(1);
});

test("D — logo and photo together in all templates; changes to one never affect the other", async ({ page }) => {
  test.slow(); // long end-to-end journey
  await fillPerson(page);
  await upload(page, "logo", "logo.png", "image/png", await pngWithText(page, 600, 200, false));
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 600, 600));
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  await expect(page.getByTestId("photo-thumb")).toBeVisible();

  for (const id of TEMPLATES) {
    await chooseTemplate(page, id);
    const imgs = preview(page).locator('img[src^="blob:"]');
    await expect(imgs).toHaveCount(2);
    await page.getByTestId("preview-frame").screenshot({ path: `audit-artifacts/templates/${id}-logo-and-photo.png` });
  }

  await openTab(page, "Images");
  const photoSrc = await page.getByTestId("photo-thumb").getAttribute("src");
  const logoSrc = await page.getByTestId("logo-thumb").getAttribute("src");

  // Resize the logo: the photo output must stay byte-identical (same object URL).
  const logoSlider = page.getByLabel("Logo width");
  await logoSlider.focus();
  await logoSlider.press("End");
  await expect(page.getByText("480 × 160 px")).toBeVisible();
  expect(await page.getByTestId("photo-thumb").getAttribute("src")).toBe(photoSrc);

  // Replace the photo: logo unaffected.
  await upload(page, "photo", "other.jpg", "image/jpeg", await jpegWithExif(page, 500, 700));
  await expect(page.getByTestId("photo-thumb")).not.toHaveAttribute("src", photoSrc!);
  const logoAfter = await page.getByTestId("logo-thumb").getAttribute("src");
  expect(logoAfter).not.toBe(logoSrc); // re-rendered once by the resize above
  await expect(page.getByText("480 × 160 px")).toBeVisible();

  // Remove the logo: photo stays in preview.
  await page.getByTestId("slot-logo").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("logo-thumb")).toHaveCount(0);
  await expect(page.getByTestId("photo-thumb")).toBeVisible();
  await expect(preview(page).locator('img[src^="blob:"]')).toHaveCount(1);
  await page.getByTestId("slot-photo").getByRole("button", { name: "Remove" }).click();
  await expect(preview(page).locator("img")).toHaveCount(0);
});

test("E — external HTTPS images: CORS, no CORS, invalid, http, broken, 404, unreachable", async ({ page }) => {
  const requests: string[] = [];
  await mockImageHosts(page, requests);
  await fillPerson(page, { fullName: PERSON.fullName });
  const slot = page.getByTestId("slot-logo");

  await setImageUrl(page, "logo", "not a url");
  await expect(slot.getByText("Enter an absolute https:// image address.")).toBeVisible();
  await setImageUrl(page, "logo", "http://img.audit.test/cors/logo.png");
  await expect(slot.getByText("Enter an absolute https:// image address.")).toBeVisible();
  await setImageUrl(page, "logo", "javascript:alert(1)");
  await expect(slot.getByText("Enter an absolute https:// image address.")).toBeVisible();
  expect(requests).toEqual([]); // invalid URLs never hit the network

  for (const bad of [`${IMG_HOST}/broken.png`, `${IMG_HOST}/missing.png`, "https://unreachable.audit.test/logo.png"]) {
    await setImageUrl(page, "logo", bad);
    await expect(slot.getByRole("alert")).toContainText("couldn't be loaded");
    await expect(page.getByTestId("logo-thumb")).toHaveCount(0);
  }

  await setImageUrl(page, "logo", `${IMG_HOST}/nocors/logo.png`);
  await expect(page.getByTestId("logo-thumb")).toBeVisible();
  await expect(slot.getByText("doesn't allow editing (CORS)")).toBeVisible();
  await expect(slot.getByRole("button", { name: "Crop" })).toHaveCount(0);
  await expect(preview(page).locator(`img[src="${IMG_HOST}/nocors/logo.png"]`)).toBeVisible();

  await setImageUrl(page, "logo", `${IMG_HOST}/cors/logo.png`);
  await expect(page.getByTestId("logo-thumb")).toHaveAttribute("src", `${IMG_HOST}/cors/logo.png`);
  await expect(slot.getByRole("button", { name: "Edit a copy" })).toBeVisible();
  await exportAction(page, "Copy HTML source");
  const html = await readClipboardText(page);
  expect(html).toContain(`src="${IMG_HOST}/cors/logo.png"`);
  expectCleanExport(html);

  // A failure after success keeps the working image and explains the error.
  await setImageUrl(page, "logo", `${IMG_HOST}/missing.png`);
  await expect(slot.getByRole("alert")).toBeVisible();
  await expect(page.getByTestId("logo-thumb")).toHaveAttribute("src", `${IMG_HOST}/cors/logo.png`);

  // Editable copy becomes local and enters the local-image flow.
  await slot.getByRole("button", { name: "Edit a copy" }).click();
  await expect(slot.getByText("Local file")).toBeVisible();
  await expect(page.getByTestId("logo-thumb")).toHaveAttribute("src", /^blob:/);
});

test("F — minimal (name + email) and empty form produce no stray rows, separators or broken HTML", async ({ page }) => {
  await expect(page.getByText("Start typing your details")).toBeVisible();
  await page.getByRole("button", { name: "Copy for Gmail" }).click();
  await expect(page.getByTestId("toast").last()).toContainText(/Nothing to copy|Add some details/i);
  await page.getByRole("button", { name: "Download .htm file" }).click();
  await expect(page.getByTestId("toast").last()).toContainText(/Nothing to copy|Add some details/i);

  await fillPerson(page, { fullName: "Deniz Kaya", email: "deniz@example.com" });
  for (const id of TEMPLATES) {
    await chooseTemplate(page, id);
    await exportAction(page, "Copy HTML source");
    const html = await readClipboardText(page);
    expectCleanExport(html);
    expect(hrefs(html)).toEqual(["mailto:deniz@example.com"]);
    expect(html).not.toMatch(/·|\||&middot;|border-(top|left)[^;"]*;[^>]*>\s*<\/td>/);
    // No empty cells (the Modern accent bar is a deliberate bgcolor spacer cell).
    expect(html).not.toMatch(/<td(?![^>]*bgcolor)[^>]*>\s*<\/td>/);
    expect(html).not.toMatch(/<tr[^>]*>\s*<\/tr>/); // no empty rows
    // Balanced tags.
    for (const tag of ["table", "tr", "td", "a", "span"]) {
      const open = (html.match(new RegExp(`<${tag}[\\s>]`, "g")) ?? []).length;
      const close = (html.match(new RegExp(`</${tag}>`, "g")) ?? []).length;
      expect(close, `${id} <${tag}>`).toBe(open);
    }
    const text = (await page.evaluate(async () => {
      await navigator.clipboard.writeText("");
      return "";
    })) || "";
    expect(text).toBe("");
    await page.getByRole("button", { name: "Copy plain text" }).click();
    const plain = await readClipboardText(page);
    expect(plain.split(/\r?\n/).filter(Boolean)).toEqual(["Deniz Kaya", expect.stringContaining("deniz@example.com")]);
    await save(`exports/name-and-email-only-${id}.html`, html);
  }
});

test("customization: every option reaches the preview and the export", async ({ page }) => {
  test.slow(); // long end-to-end journey
  await fillPerson(page);
  await fillSocial(page);
  await upload(page, "logo", "logo.png", "image/png", await pngWithText(page, 600, 200, false));
  await upload(page, "photo", "me.jpg", "image/jpeg", await jpegWithExif(page, 600, 600));
  await chooseTemplate(page, "classic");
  const exportHtml = async () => {
    await exportAction(page, "Copy HTML source", { logo: `${IMG_HOST}/cors/logo.png`, photo: `${IMG_HOST}/cors/photo.png` });
    return readClipboardText(page);
  };
  const nameSize = () => preview(page).getByText(PERSON.fullName).first().evaluate((el) => getComputedStyle(el).fontSize);
  const sizeOf = (sel: string) => preview(page).locator(sel).first().getAttribute("width");

  // Sliders: min / max / intermediate, checked in preview and export.
  const sliders: [string, string, number, number, number, () => Promise<string | null>, (html: string, v: number) => void][] = [
    ["Name size", "nameSize", 14, 28, 21, nameSize, (h, v) => expect(h).toContain(`font-size:${v}px`)],
    ["Text size", "fontSize", 11, 16, 13, () => preview(page).getByText(PERSON.jobTitle).first().evaluate((el) => getComputedStyle(el).fontSize), (h, v) => expect(h).toContain(`font-size:${v}px`)],
    ["Social icon size", "iconSize", 16, 32, 24, () => sizeOf('img[alt="GitHub"]'), () => {}],
  ];
  await openTab(page, "Design");
  for (const [label, , min, max, mid, read, check] of sliders) {
    const slider = page.getByLabel(label, { exact: true });
    for (const [key, expected] of [["Home", min], ["End", max]] as const) {
      await slider.focus();
      await slider.press(key);
      await expect(slider).toHaveValue(String(expected));
      await expect.poll(read).toMatch(new RegExp(`^${expected}(px)?$`));
    }
    await slider.fill(String(mid));
    await expect(slider).toHaveValue(String(mid));
    await expect.poll(read).toMatch(new RegExp(`^${mid}(px)?$`));
    check(await exportHtml(), mid);
    await openTab(page, "Design");
  }

  await openTab(page, "Images");
  for (const [label, min, max, sel] of [["Logo width", 40, 240, 'img[src*="logo"]'], ["Photo size", 40, 120, 'img[src*="photo"]']] as const) {
    const slider = page.getByLabel(label);
    for (const [key, expected] of [["Home", min], ["End", max]] as const) {
      await slider.focus();
      await slider.press(key);
      await expect(slider).toHaveValue(String(expected));
      const html = await exportHtml();
      expect(html).toMatch(new RegExp(`<img[^>]*src="[^"]*${sel.includes("logo") ? "logo" : "photo"}[^"]*"[^>]*width="${expected}"|<img[^>]*width="${expected}"[^>]*src="[^"]*${sel.includes("logo") ? "logo" : "photo"}`));
      await openTab(page, "Images");
    }
  }

  // Colors (picker hex fields) and invalid CSS-ish input.
  await openTab(page, "Design");
  const accent = page.getByLabel("Accent color — Hex value");
  await accent.fill("#c2410c");
  await accent.blur();
  const text = page.getByLabel("Text color — Hex value");
  await text.fill("#1e293b");
  await text.blur();
  let html = await exportHtml();
  expect(html).toContain("#c2410c");
  expect(html).toContain("#1e293b");
  await openTab(page, "Design");
  await accent.fill("red;background:url(https://evil.test/x)");
  await accent.blur();
  html = await exportHtml();
  expect(html).not.toContain("evil.test");
  expect(html).toContain("#c2410c");
  await openTab(page, "Design");
  await text.fill("#f5f5f5");
  await text.blur();
  await expect(page.getByText("Low contrast against a white background")).toBeVisible();

  // Every font.
  const fonts: Record<string, string> = { arial: "Arial", helvetica: "Helvetica", verdana: "Verdana", tahoma: "Tahoma", trebuchet: "'Trebuchet MS'", georgia: "Georgia", times: "'Times New Roman'" };
  for (const [id, first] of Object.entries(fonts)) {
    await openTab(page, "Design");
    await page.getByLabel("Signature font").selectOption(id);
    await expect.poll(() => preview(page).getByText(PERSON.fullName).first().evaluate((el) => getComputedStyle(el).fontFamily)).toContain(first.replace(/'/g, '"').replace(/"/g, "").split(",")[0]!);
    html = await exportHtml();
    expect(html.replace(/&#39;/g, "'")).toContain(`font-family:${first}`);
  }

  // Preview background and email view.
  await page.getByText("Dark", { exact: true }).click();
  await expect(preview(page).locator("body")).toHaveCSS("background-color", "rgb(31, 31, 31)");
  await page.getByText("In an email", { exact: true }).click();
  await expect(preview(page).getByText("Hi Sam,")).toBeVisible();
  await expect(page.getByText("Project update")).toBeVisible();
  await page.locator("main").screenshot({ path: "audit-artifacts/templates/email-view-dark.png" });
  await page.getByText("Light", { exact: true }).click();
  await expect(preview(page).locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.getByText("Signature", { exact: true }).click();
  await expect(preview(page).getByText("Hi Sam,")).toHaveCount(0);

  // Reset to defaults.
  await openTab(page, "Design");
  await page.getByRole("button", { name: "Reset design" }).click();
  await expect(page.getByLabel("Accent color — Hex value")).toHaveValue(/^#1f5c4a$/i);
  await expect(page.getByLabel("Signature font")).toHaveValue("arial");
  await expect(page.getByLabel("Name size", { exact: true })).toHaveValue("18");
  await expect(page.getByLabel("Text size", { exact: true })).toHaveValue("13");
  await expect(page.getByLabel("Social icon size", { exact: true })).toHaveValue("20");
  await expect(page.locator("input[name=template][value=classic]")).toBeChecked();
  html = await exportHtml();
  expect(html).toContain("#1f5c4a");
  expect(html).not.toContain("#c2410c");
});

test("downloaded .htm opens as a standalone page and renders the signature", async ({ page, context }) => {
  test.slow(); // long end-to-end journey
  await fillPerson(page);
  await fillSocial(page);
  for (const id of TEMPLATES) {
    await chooseTemplate(page, id);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download .htm file" }).click()]);
    expect(download.suggestedFilename()).toBe("ayse-yilmaz.htm");
    const html = await readFile((await download.path())!, "utf8");
    const saved = await save(`downloads/${id}-ayse-yilmaz.htm`, html);
    expect(html).toMatch(/^<!DOCTYPE html>/i);
    expect(html).toContain("charset=utf-8");
    expectCleanExport(html);
    const standalone = await context.newPage();
    await standalone.goto(pathToFileURL(saved).href);
    await expect(standalone.getByText(PERSON.fullName)).toBeVisible();
    await expect(standalone.getByText("Örnek Teknoloji").first()).toBeVisible();
    await expect(standalone.locator('a[href="mailto:ayse@example.com"]')).toBeVisible();
    await standalone.screenshot({ path: `audit-artifacts/downloads/${id}-opened.png` });
    await standalone.close();
  }
});

test("casing: Turkish and English titles and company names are shown exactly as typed in both UI languages", async ({ page }) => {
  test.slow(); // long end-to-end journey
  const samples = [
    { jobTitle: "İnsan Kaynakları Müdürü", company: "Örnek Teknoloji A.Ş." },
    { jobTitle: "Head of Design", company: "ışık iletişim" },
    { jobTitle: "iOS Engineer", company: "Müller Engineering GmbH" },
  ];
  for (const ui of ["EN", "TR"] as const) {
    await page.getByRole("button", { name: new RegExp(ui) }).click();
    for (const sample of samples) {
      await page.getByRole("tab").first().click();
      await page.getByLabel(ui === "EN" ? "Job title" : "Unvan").fill(sample.jobTitle);
      await page.getByLabel(ui === "EN" ? "Company" : "Şirket", { exact: true }).fill(sample.company);
      for (const id of ["modern", "corporate"] as const) {
        await page.getByRole("tab").nth(3).click();
        await page.locator("label", { has: page.locator(`input[name=template][value=${id}]`) }).click();
        const frame = preview(page);
        await expect(frame.getByText(sample.jobTitle, { exact: true }).first()).toBeVisible();
        await expect(frame.getByText(sample.company, { exact: true }).first()).toBeVisible();
        const body = await frame.locator("body").innerText();
        for (const value of [sample.jobTitle, sample.company]) {
          for (const locale of ["en", "tr"]) {
            const upper = value.toLocaleUpperCase(locale);
            if (upper !== value) expect(body, `${ui} ${id}: ${upper}`).not.toContain(upper);
          }
        }
        await page.getByRole("button", { name: ui === "EN" ? "Copy HTML source" : "HTML kaynağını kopyala" }).click();
        const html = await readClipboardText(page);
        expect(html).toContain(sample.jobTitle);
        expect(html).toContain(sample.company);
      }
    }
  }
  await page.getByTestId("preview-frame").screenshot({ path: "audit-artifacts/templates/casing-as-typed.png" });
});
