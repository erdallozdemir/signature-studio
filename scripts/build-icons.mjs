#!/usr/bin/env node
/**
 * Regenerates the social icon PNGs in public/icons/social/.
 *
 * Each icon is a 64×64 PNG (2× for display sizes up to 32 px): a circular
 * badge in the platform's brand color with a white glyph.
 *
 * Glyph sources (see docs/ICONS.md):
 *  - simple-icons (CC0-1.0) for GitHub, Instagram, Facebook, X, YouTube,
 *    WhatsApp and Telegram.
 *  - Hand-drawn in this file for LinkedIn ("in" monogram, simple-icons does
 *    not ship it) and the generic website globe.
 *
 * Rasterization uses the Chromium that Playwright already installs, so no
 * extra image library is needed.
 *
 * Usage: npm run icons
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { siFacebook, siGithub, siInstagram, siTelegram, siWhatsapp, siX, siYoutube } from "simple-icons";

const OUT = fileURLToPath(new URL("../public/icons/social/", import.meta.url));
const SIZE = 64;
const GLYPH = 32; // glyph box inside the 64 px badge

/** Wrap a 24×24 path into a badge. */
function badge(color, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <circle cx="32" cy="32" r="32" fill="${color}"/>
  <g transform="translate(${(SIZE - GLYPH) / 2} ${(SIZE - GLYPH) / 2}) scale(${GLYPH / 24})">${inner}</g>
</svg>`;
}

const fromSimpleIcon = (icon, color = `#${icon.hex}`) => badge(color, `<path fill="#ffffff" d="${icon.path}"/>`);

const ICONS = {
  github: fromSimpleIcon(siGithub),
  instagram: fromSimpleIcon(siInstagram),
  facebook: fromSimpleIcon(siFacebook),
  x: fromSimpleIcon(siX),
  youtube: fromSimpleIcon(siYoutube),
  whatsapp: fromSimpleIcon(siWhatsapp),
  telegram: fromSimpleIcon(siTelegram),
  // Original "in" monogram drawn for this project.
  linkedin: badge(
    "#0a66c2",
    `<g fill="#ffffff">
      <rect x="3.5" y="9" width="4" height="11.5" rx="0.6"/>
      <circle cx="5.5" cy="5" r="2.3"/>
      <path d="M10.5 9h3.8v1.7c.7-1.2 2.1-2 3.9-2 3 0 4.3 1.9 4.3 5.2v6.6h-4v-6c0-1.6-.5-2.5-1.9-2.5s-2.1 1-2.1 2.6v5.9h-4z"/>
    </g>`,
  ),
  // Original generic globe for personal websites.
  website: badge(
    "#3f3f46",
    `<g fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round">
      <circle cx="12" cy="12" r="9.2"/>
      <ellipse cx="12" cy="12" rx="4" ry="9.2"/>
      <path d="M3 12h18M4.4 7.2h15.2M4.4 16.8h15.2"/>
    </g>`,
  ),
};

// App favicon (not a social icon): an ink-green tile with a signature stroke.
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#1f5c4a"/>
  <path d="M12 41c6-1 9-14 13-22 3-6 6-3 4 3-2 7-6 17-3 19 3 2 7-9 10-9 2 0-1 7 2 7 3 0 5-4 8-4 2 0 3 2 6 2" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M14 49h36" stroke="#9fd3bd" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const targets = [
    ...Object.entries(ICONS).map(([id, svg]) => [`icons/social/${id}.png`, svg]),
    ["favicon.png", FAVICON],
  ];
  for (const [path, svg] of targets) {
    const base64 = await page.evaluate(async ({ svg, size }) => {
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        canvas.getContext("2d").drawImage(img, 0, 0, size, size);
        return canvas.toDataURL("image/png").split(",")[1];
      } finally {
        URL.revokeObjectURL(url);
      }
    }, { svg, size: SIZE });
    await writeFile(fileURLToPath(new URL(`../public/${path}`, import.meta.url)), Buffer.from(base64, "base64"));
    console.log(`icons: wrote public/${path}`);
  }
} finally {
  await browser.close();
}
