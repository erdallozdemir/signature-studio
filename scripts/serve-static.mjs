#!/usr/bin/env node
/**
 * Minimal static file server for the production export in `out/`.
 *
 * It applies the response headers declared in `vercel.json`, so the
 * Content-Security-Policy and other security headers can be tested locally
 * (Playwright uses this server). It is a local preview tool only — not a
 * production server.
 *
 * Usage: node scripts/serve-static.mjs [--port 4173]
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outDir = join(root, "out");
const portArg = process.argv.indexOf("--port");
const port = Number(portArg > -1 ? process.argv[portArg + 1] : process.env.PORT ?? 4173);

const vercel = JSON.parse(await readFile(join(root, "vercel.json"), "utf8"));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

/** Convert a Vercel `source` pattern like `/icons/social/(.*)` to a RegExp. */
function sourceToRegExp(source) {
  const escape = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${source.split("(.*)").map(escape).join(".*")}$`);
}

const headerRules = (vercel.headers ?? []).map((rule) => ({
  test: sourceToRegExp(rule.source),
  headers: rule.headers,
}));

function headersFor(pathname) {
  const result = {};
  for (const rule of headerRules) {
    if (rule.test.test(pathname)) {
      for (const { key, value } of rule.headers) result[key] = value;
    }
  }
  // HSTS is meaningless over plain-http localhost.
  delete result["Strict-Transport-Security"];
  // upgrade-insecure-requests would break plain-http localhost testing.
  if (result["Content-Security-Policy"]) {
    result["Content-Security-Policy"] = result["Content-Security-Policy"]
      .replace(/;\s*upgrade-insecure-requests/, "");
  }
  return result;
}

async function resolveFile(pathname) {
  const decoded = decodeURIComponent(pathname);
  const candidates = [decoded, `${decoded}.html`, join(decoded, "index.html")];
  for (const candidate of candidates) {
    const full = normalize(join(outDir, candidate));
    if (!full.startsWith(outDir + sep) && full !== outDir) return null;
    try {
      const info = await stat(full);
      if (info.isFile()) return full;
    } catch {
      /* try next */
    }
  }
  return null;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    let file = await resolveFile(url.pathname === "/" ? "/index.html" : url.pathname);
    let status = 200;
    if (!file) {
      file = join(outDir, "404.html");
      status = 404;
    }
    const body = await readFile(file);
    res.writeHead(status, {
      "Content-Type": MIME[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
      ...headersFor(url.pathname),
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Internal error");
    console.error(error);
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Serving ${outDir} on http://127.0.0.1:${port}`);
});
