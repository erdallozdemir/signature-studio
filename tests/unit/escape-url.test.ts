import { describe, expect, it } from "vitest";
import { escapeAttr, escapeHtml, stripUnsafeChars } from "@/lib/security/escape";
import { contrastRatio, isHexColor, mixHex, normalizeHex } from "@/lib/security/color";
import { hostMatches, normalizeEmail, normalizeHttpsUrl, normalizeImageUrl, normalizeWebsiteUrl } from "@/lib/security/url";

describe("HTML escaping", () => {
  it("escapes the five HTML-significant characters", () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&</a>`)).toBe("&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
  });

  it("removes control and bidi-override characters", () => {
    const rlo = String.fromCharCode(0x202e);
    const nul = String.fromCharCode(0);
    expect(stripUnsafeChars(`abc${rlo}def${nul}`)).toBe("abcdef");
  });

  it("keeps Turkish and other Unicode text intact", () => {
    expect(escapeHtml("Çağrı Şükrü İğdır ıöü")).toBe("Çağrı Şükrü İğdır ıöü");
  });

  it("flattens newlines in attributes", () => {
    expect(escapeAttr('a\n"b"')).toBe("a &quot;b&quot;");
  });
});

describe("URL validation", () => {
  it.each([
    ["example.com", "https://example.com/"],
    ["https://example.com/path?q=1", "https://example.com/path?q=1"],
    ["http://example.com", "http://example.com/"],
    ["www.örnek.com.tr", "https://www.xn--rnek-4qa.com.tr/"],
  ])("accepts website %s", (input, expected) => {
    expect(normalizeWebsiteUrl(input)).toEqual({ ok: true, url: expected });
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox",
    "blob:https://example.com/123",
    "file:///etc/passwd",
    "ftp://example.com",
    "mailto:a@b.com",
    "https://user:pass@example.com",
    "https://localhost/",
    "https://127.0.0.1/",
    "https://exa mple.com",
    "https://example.com/<script>",
    'https://example.com/"onmouseover="x',
    "https://example.com:8080/",
    "https://",
    "",
  ])("rejects unsafe or invalid website %j", (input) => {
    expect(normalizeWebsiteUrl(input).ok).toBe(false);
  });

  it("rejects a tab or newline smuggled into javascript:", () => {
    expect(normalizeWebsiteUrl("java\tscript:alert(1)").ok).toBe(false);
    expect(normalizeWebsiteUrl("java\nscript:alert(1)").ok).toBe(false);
  });

  it("image URLs must be absolute https", () => {
    expect(normalizeImageUrl("https://cdn.example.com/a.png").ok).toBe(true);
    expect(normalizeImageUrl("http://cdn.example.com/a.png").ok).toBe(false);
    expect(normalizeImageUrl("cdn.example.com/a.png").ok).toBe(false);
    expect(normalizeImageUrl("data:image/png;base64,AAAA").ok).toBe(false);
  });

  it("upgrades http profile links to https", () => {
    expect(normalizeHttpsUrl("http://github.com/octocat")).toEqual({ ok: true, url: "https://github.com/octocat" });
  });

  it("matches hosts and subdomains but not look-alikes", () => {
    expect(hostMatches("www.linkedin.com", ["linkedin.com"])).toBe(true);
    expect(hostMatches("linkedin.com", ["linkedin.com"])).toBe(true);
    expect(hostMatches("evil-linkedin.com", ["linkedin.com"])).toBe(false);
    expect(hostMatches("linkedin.com.evil.io", ["linkedin.com"])).toBe(false);
  });
});

describe("email validation", () => {
  it("accepts normal addresses", () => {
    expect(normalizeEmail(" name.surname+tag@sub.example.co ")).toEqual({
      ok: true,
      email: "name.surname+tag@sub.example.co",
      href: "mailto:name.surname+tag@sub.example.co",
    });
  });
  it.each(["name", "name@", "@example.com", "a@b", "a b@example.com", "a@example.com?bcc=x@y.com", "a..b@example.com", '"><script>@x.com'])(
    "rejects %j",
    (input) => {
      expect(normalizeEmail(input).ok).toBe(false);
    },
  );
});

describe("colors", () => {
  it("only accepts #rrggbb", () => {
    expect(isHexColor("#1f5c4a")).toBe(true);
    expect(isHexColor("red")).toBe(false);
    expect(isHexColor("#1f5c4a;background:url(x)")).toBe(false);
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("expression(alert(1))")).toBeNull();
  });
  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});
