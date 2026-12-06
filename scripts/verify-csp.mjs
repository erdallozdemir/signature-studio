#!/usr/bin/env node
/**
 * Verifies the output of `scripts/csp-postbuild.mjs` (run after `npm run build`).
 *
 * Every exported HTML page must carry exactly one
 * `<meta http-equiv="Content-Security-Policy">` whose `script-src` lists a
 * SHA-256 hash for each inline script on that page and never allows
 * `'unsafe-inline'` or `'unsafe-eval'`. Exits with an error otherwise.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = fileURLToPath(new URL("../out", import.meta.url));
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const META = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"\/?>/gi;

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(full);
    else if (entry.name.endsWith(".html")) yield full;
  }
}

const problems = [];
let pages = 0;

for await (const file of htmlFiles(outDir)) {
  pages += 1;
  const name = relative(outDir, file);
  const html = await readFile(file, "utf8");
  const metas = [...html.matchAll(META)].map((m) => m[1] ?? "");
  if (metas.length !== 1) {
    problems.push(`${name}: expected 1 CSP meta tag, found ${metas.length}`);
    continue;
  }
  const scriptSrc = metas[0].split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src ")) ?? "";
  if (!scriptSrc) problems.push(`${name}: CSP meta tag has no script-src`);
  if (/'unsafe-(inline|eval)'/.test(scriptSrc)) problems.push(`${name}: script-src allows unsafe-inline or unsafe-eval`);
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    const body = match[1] ?? "";
    if (body.length === 0) continue;
    const hash = `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;
    if (!scriptSrc.includes(hash)) problems.push(`${name}: inline script ${hash} is not in script-src`);
  }
}

if (pages === 0) problems.push("no HTML pages found in out/ (run `npm run build` first)");

if (problems.length > 0) {
  console.error(`verify-csp: ${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`verify-csp: ${pages} page(s) carry a hash-based script CSP covering every inline script.`);
