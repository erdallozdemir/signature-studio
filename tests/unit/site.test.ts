import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { siteUrl } from "@/config/site";

function setEnv(site?: string, vercel?: string) {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", site ?? "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", vercel ?? "");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("siteUrl", () => {
  it("is undefined without configuration, so no address is guessed", () => {
    setEnv();
    expect(siteUrl()).toBeUndefined();
  });

  it("uses the Vercel production domain over https", () => {
    setEnv(undefined, "signature-studio-iota.vercel.app");
    expect(siteUrl()?.href).toBe("https://signature-studio-iota.vercel.app/");
  });

  it("prefers NEXT_PUBLIC_SITE_URL", () => {
    setEnv("https://example.com", "signature-studio-iota.vercel.app");
    expect(siteUrl()?.href).toBe("https://example.com/");
  });

  it.each(["http://example.com", "javascript:alert(1)", "not a url", "ftp://example.com"])("rejects %s", (value) => {
    setEnv(value);
    expect(siteUrl()).toBeUndefined();
  });
});

describe("robots.txt and sitemap.xml", () => {
  it("allow crawling and omit URLs when the site URL is unknown", () => {
    setEnv();
    expect(robots()).toEqual({ rules: { userAgent: "*", allow: "/" } });
    expect(sitemap()).toEqual([]);
  });

  it("point at the production URL when it is known", () => {
    setEnv(undefined, "signature-studio-iota.vercel.app");
    expect(robots().sitemap).toBe("https://signature-studio-iota.vercel.app/sitemap.xml");
    expect(sitemap()).toEqual([{ url: "https://signature-studio-iota.vercel.app/", changeFrequency: "monthly", priority: 1 }]);
  });
});
