#!/usr/bin/env node
/**
 * Copies the self-hosted UI fonts from the @fontsource packages into
 * public/fonts/. Fonts are served from this app's own origin; no external
 * font service is used at build or run time.
 *
 *  - Instrument Sans (variable weight) — SIL Open Font License 1.1
 *  - Instrument Serif (400 regular/italic) — SIL Open Font License 1.1
 *
 * Only the Latin and Latin Extended subsets are copied (covers English and
 * Turkish). Usage: npm run fonts
 */
import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const out = fileURLToPath(new URL("public/fonts/", root));
const files = [
  ["@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2", "instrument-sans-latin.woff2"],
  ["@fontsource-variable/instrument-sans/files/instrument-sans-latin-ext-wght-normal.woff2", "instrument-sans-latin-ext.woff2"],
  ["@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", "instrument-serif-latin.woff2"],
  ["@fontsource/instrument-serif/files/instrument-serif-latin-ext-400-normal.woff2", "instrument-serif-latin-ext.woff2"],
  ["@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2", "instrument-serif-latin-italic.woff2"],
  ["@fontsource/instrument-serif/files/instrument-serif-latin-ext-400-italic.woff2", "instrument-serif-latin-ext-italic.woff2"],
  ["@fontsource-variable/instrument-sans/LICENSE", "LICENSE-instrument-sans.txt"],
  ["@fontsource/instrument-serif/LICENSE", "LICENSE-instrument-serif.txt"],
];

await mkdir(out, { recursive: true });
for (const [from, to] of files) {
  await copyFile(fileURLToPath(new URL(`node_modules/${from}`, root)), `${out}${to}`);
  console.log(`fonts: public/fonts/${to}`);
}
