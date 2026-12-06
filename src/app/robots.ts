import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";

// Generated once at build time (static export).
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: { userAgent: "*", allow: "/" },
    ...(base ? { sitemap: new URL("/sitemap.xml", base).href } : {}),
  };
}
