/**
 * Shared helpers for the final audit suite. Evidence files are written to
 * audit-artifacts/ (git-ignored). All people, companies and addresses are
 * fictional; images are generated in the browser.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect, type Page, type Route } from "@playwright/test";
import { openTab, pngWithText, preview } from "../utils";

export const ART = join(process.cwd(), "audit-artifacts");

export async function save(relative: string, data: string | Buffer) {
  const path = join(ART, relative);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
  return path;
}

export const PERSON = {
  fullName: "Ayşe Yılmaz",
  jobTitle: "Head of Design",
  company: "Örnek Teknoloji",
  department: "Product Design",
  workPhone: "+90 212 555 01 23",
  mobilePhone: "+90 532 123 45 67",
  email: "ayse@example.com",
  website: "example.com",
  address: "Levent Mah. Örnek Sok. No:1, İstanbul",
  tagline: "Design that ships",
};

/** Social inputs (mix of handles and URLs) and the URL each must resolve to. */
export const SOCIAL: Record<string, { label: string; input: string; href: string; name: string }> = {
  linkedin: { label: "LinkedIn", input: "ayse-yilmaz", href: "https://www.linkedin.com/in/ayse-yilmaz", name: "LinkedIn" },
  github: { label: "GitHub", input: "https://github.com/ayseyilmaz", href: "https://github.com/ayseyilmaz", name: "GitHub" },
  instagram: { label: "Instagram", input: "@ayse.yilmaz", href: "https://www.instagram.com/ayse.yilmaz/", name: "Instagram" },
  facebook: { label: "Facebook", input: "facebook.com/ornekteknoloji", href: "https://facebook.com/ornekteknoloji", name: "Facebook" },
  x: { label: "X", input: "@ayseyilmaz", href: "https://x.com/ayseyilmaz", name: "X" },
  youtube: { label: "YouTube", input: "@ornektech", href: "https://www.youtube.com/@ornektech", name: "YouTube" },
  whatsapp: { label: "WhatsApp", input: "+90 532 123 45 67", href: "https://wa.me/905321234567", name: "WhatsApp" },
  telegram: { label: "Telegram", input: "@ayseyilmaz", href: "https://t.me/ayseyilmaz", name: "Telegram" },
  website: { label: "Personal website", input: "ayseyilmaz.dev", href: "https://ayseyilmaz.dev/", name: "Website" },
};

/** Exported social icons: jsDelivr, this repository, pinned to a 40-character commit SHA. */
export const ICON_CDN_PATTERN = String.raw`https://cdn\.jsdelivr\.net/gh/erdallozdemir/signature-studio@[0-9a-f]{40}/public/icons/social`;

export const CONTACT_HREFS = ["tel:+902125550123", "tel:+905321234567", "mailto:ayse@example.com", "https://example.com/"];

export const TEMPLATES = ["classic", "corporate", "minimal", "modern"] as const;

export async function fillPerson(page: Page, person: Partial<typeof PERSON> = PERSON) {
  await openTab(page, "Details");
  const labels: Record<keyof typeof PERSON, [string, boolean?]> = {
    fullName: ["Full name"],
    jobTitle: ["Job title"],
    company: ["Company", true],
    department: ["Department"],
    workPhone: ["Work phone"],
    mobilePhone: ["Mobile phone"],
    email: ["Email address"],
    website: ["Website"],
    address: ["Company address"],
    tagline: ["Tagline"],
  };
  for (const [key, value] of Object.entries(person) as [keyof typeof PERSON, string][]) {
    const [label, exact] = labels[key];
    await page.getByLabel(label, { exact: exact ?? false }).fill(value);
  }
}

export async function fillSocial(page: Page) {
  await openTab(page, "Social");
  for (const s of Object.values(SOCIAL)) await page.getByLabel(s.label, { exact: true }).fill(s.input);
}

export async function chooseTemplate(page: Page, id: (typeof TEMPLATES)[number]) {
  await openTab(page, "Design");
  // Click the visible card (as a user would); the radio itself is visually hidden.
  await page.locator("label", { has: page.locator(`input[name=template][value=${id}]`) }).click();
  await expect(page.locator(`input[name=template][value=${id}]`)).toBeChecked();
}

export async function upload(page: Page, role: "logo" | "photo", name: string, mimeType: string, buffer: Buffer) {
  await openTab(page, "Images");
  await page.getByTestId(`${role}-file`).setInputFiles({ name, mimeType, buffer });
}

/**
 * Reads text/html + text/plain from the real system clipboard (Chromium).
 * The copy toast can appear before the asynchronous clipboard write lands
 * (and an earlier toast may still be visible), so wait for the rich item.
 */
export async function readClipboard(page: Page) {
  const read = () =>
    page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      const item = items[0]!;
      const get = async (type: string) => (item.types.includes(type) ? (await item.getType(type)).text() : null);
      return { types: [...item.types], html: await get("text/html"), text: await get("text/plain") };
    });
  let clip: Awaited<ReturnType<typeof read>> | undefined;
  await expect
    .poll(async () => {
      clip = await read().catch(() => undefined);
      return clip?.html != null;
    })
    .toBe(true);
  return clip!;
}

export async function readClipboardText(page: Page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

/** Clicks an export button; resolves the local-image dialog if it opens. */
export async function exportAction(page: Page, button: string, local?: "without" | { logo?: string; photo?: string }) {
  await page.getByRole("button", { name: button }).click();
  const dialog = page.getByRole("dialog", { name: "Your signature has local images" });
  if (!local) {
    await expect(dialog).toHaveCount(0);
    return;
  }
  await expect(dialog).toBeVisible();
  if (local === "without") {
    await dialog.getByText("Export without local images").click();
  } else {
    await dialog.getByText("Add a public HTTPS link").click();
    if (local.logo) await dialog.getByLabel("Public image URL for the logo").fill(local.logo);
    if (local.photo) await dialog.getByLabel("Public image URL for the photo").fill(local.photo);
  }
  await dialog.getByTestId("local-continue").click();
  await expect(dialog).toBeHidden();
}

export function hrefs(html: string): string[] {
  return [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, "&"));
}

export function srcs(html: string): string[] {
  return [...html.matchAll(/src="([^"]*)"/g)].map((m) => m[1]!);
}

/** Every export must be free of blob:, data:, base64 and script. */
export function expectCleanExport(html: string) {
  expect(html).not.toMatch(/blob:|data:|base64|<script|javascript:|\son[a-z]+=|\sclass=/i);
  for (const src of srcs(html)) expect(src).toMatch(/^https:\/\//);
}

/** Visible preview document HTML (inside the sandboxed iframe). */
export async function previewHtml(page: Page) {
  return preview(page).locator("body").evaluate((body) => body.innerHTML);
}

/* ------------------------------------------------ simulated image hosts */

export const IMG_HOST = "https://img.audit.test";

/**
 * Simulates external HTTPS image hosts with Playwright routing (no real
 * third-party server is contacted):
 *   /cors/*     image with Access-Control-Allow-Origin: *
 *   /nocors/*   image without CORS headers
 *   /broken.png bytes that are not an image
 *   /missing    404
 * and https://unreachable.audit.test fails at DNS level.
 */
export async function mockImageHosts(page: Page, log: string[] = []) {
  const logoPng = await pngWithText(page, 480, 160, false);
  const photoPng = await pngWithText(page, 400, 400, false);
  await page.route("https://unreachable.audit.test/**", (route) => {
    log.push(route.request().url());
    return route.abort("namenotresolved");
  });
  await page.route(`${IMG_HOST}/**`, async (route: Route) => {
    const url = new URL(route.request().url());
    log.push(url.href);
    const body = url.pathname.includes("photo") ? photoPng : logoPng;
    if (url.pathname.startsWith("/cors/")) {
      return route.fulfill({ status: 200, body, headers: { "content-type": "image/png", "access-control-allow-origin": "*" } });
    }
    if (url.pathname.startsWith("/nocors/")) {
      // Playwright adds a permissive CORS header to fulfilled responses that have none,
      // so a server that refuses this origin is simulated with a foreign allowed origin.
      return route.fulfill({ status: 200, body, headers: { "content-type": "image/png", "access-control-allow-origin": "https://another-site.example" } });
    }
    if (url.pathname === "/broken.png") {
      return route.fulfill({ status: 200, body: "this is not an image", headers: { "content-type": "image/png", "access-control-allow-origin": "*" } });
    }
    return route.fulfill({ status: 404, body: "not found", headers: { "access-control-allow-origin": "*" } });
  });
}

export async function setImageUrl(page: Page, role: "logo" | "photo", url: string) {
  await openTab(page, "Images");
  const slot = page.getByTestId(`slot-${role}`);
  const details = slot.locator("details");
  if (!(await details.evaluate((d: HTMLDetailsElement) => d.open))) await slot.locator("summary").click();
  await slot.locator('input[type="url"]').fill(url);
  await slot.getByRole("button", { name: "Use URL" }).click();
}

/** Parses "~2,377 / 10,000 characters" from the Gmail meter. */
export async function meterCount(page: Page) {
  const meter = page.getByTestId("gmail-meter");
  const text = (await meter.textContent()) ?? "";
  const match = text.match(/~?([\d,.]+)\s*\/\s*10[,.]000/);
  return { count: match ? Number(match[1]!.replace(/[,.]/g, "")) : NaN, level: await meter.getAttribute("data-level"), text };
}
