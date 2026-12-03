import type { NextConfig } from "next";

/**
 * Signature Studio is a fully static, browser-only application.
 * `output: "export"` produces a plain `out/` folder (HTML/CSS/JS) that can be
 * served by any static host. Security headers for hosting live in
 * `vercel.json`; a hash-based script CSP is injected by
 * `scripts/csp-postbuild.mjs` after the build.
 */
const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  trailingSlash: false,
};

export default nextConfig;
