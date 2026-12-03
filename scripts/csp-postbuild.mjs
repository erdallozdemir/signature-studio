#!/usr/bin/env node
/**
 * Post-build hardening for the static export.
 *
 * Next.js emits small inline bootstrap scripts in every exported HTML page.
 * Instead of allowing arbitrary inline scripts, this script computes a
 * SHA-256 hash for each inline script and injects a page-specific
 * `<meta http-equiv="Content-Security-Policy">` that only allows `'self'`
 * scripts plus those exact hashes.
 *
 * The HTTP header CSP in `vercel.json` still applies on top of this. Browsers
 * enforce *both* policies, so the effective script policy is the stricter,
 * hash-based one.
 */
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = fileURLToPath(new URL("../out", import.meta.url));
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi;

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(full);
    else if (entry.name.endsWith(".html")) yield full;
  }
}

let pages = 0;
for await (const file of htmlFiles(outDir)) {
  let html = await readFile(file, "utf8");
  if (html.includes('http-equiv="Content-Security-Policy"')) continue;

  const hashes = new Set();
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    const body = match[1] ?? "";
    if (body.length === 0) continue;
    hashes.add(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }

  const policy = [
    `script-src 'self' ${[...hashes].join(" ")}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
  ].join("; ");

  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}"/>`;
  if (!/<head[^>]*>/i.test(html)) throw new Error(`No <head> in ${file}`);
  html = html.replace(/<head[^>]*>/i, (head) => `${head}${meta}`);
  await writeFile(file, html, "utf8");
  pages += 1;
}

console.log(`csp-postbuild: injected hash-based script CSP into ${pages} page(s).`);
