/**
 * Absolute site URL, resolved at build time, for the canonical link, social
 * preview images, robots.txt and the sitemap.
 *
 * Production (https://signature-studio-iota.vercel.app) is built on Vercel,
 * which provides VERCEL_PROJECT_PRODUCTION_URL. Other hosts can set
 * NEXT_PUBLIC_SITE_URL. Without either (local builds, CI), the URL-dependent
 * tags and entries are left out instead of pointing at a guessed address.
 */
export function siteUrl(): URL | undefined {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const raw = process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : "");
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}
