import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";

// Generated once at build time (static export).
export const dynamic = "force-static";

/** A single-page app: the sitemap lists the home page when the site URL is known. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return base ? [{ url: base.href, changeFrequency: "monthly", priority: 1 }] : [];
}
