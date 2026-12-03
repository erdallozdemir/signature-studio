import { describe, expect, it } from "vitest";
import { normalizePhone, telHref, whatsappHref } from "@/lib/phone";
import { resolveSocialUrl } from "@/lib/signature/social";

describe("phone normalization (E.164)", () => {
  it.each([
    ["+90 212 555 01 23", "+902125550123"],
    ["+90 (532) 000-00-00", "+905320000000"],
    ["0090 532 000 00 00", "+905320000000"],
    ["+44 (0)20 7946 0958", "+442079460958"],
    ["+1 555.010.0199", "+15550100199"],
    ["+49/30/123456", "+4930123456"],
  ])("normalizes %s", (input, e164) => {
    const result = normalizePhone(input);
    expect(result).toMatchObject({ ok: true, e164 });
    if (result.ok) expect(telHref(result.e164)).toBe(`tel:${e164}`);
  });

  it("keeps the user's formatting for display", () => {
    expect(normalizePhone("  +90  212 555 01 23 ")).toMatchObject({ ok: true, display: "+90 212 555 01 23" });
  });

  it("never guesses a country code", () => {
    expect(normalizePhone("0532 000 00 00")).toEqual({ ok: false, reason: "missingCountryCode" });
    expect(normalizePhone("(212) 555-0123")).toEqual({ ok: false, reason: "missingCountryCode" });
  });

  it.each(["+0 123 4567", "+12", "+1234567890123456", "+90 532 abc", "call me", "+90+532", "tel:+905320000000", "1".repeat(41)])(
    "rejects %j",
    (input) => {
      expect(normalizePhone(input).ok).toBe(false);
    },
  );

  it("treats blank input as empty", () => {
    expect(normalizePhone("   ")).toEqual({ ok: false, reason: "empty" });
  });
});

describe("WhatsApp links", () => {
  it("builds wa.me links from international numbers", () => {
    expect(whatsappHref("+90 532 000 00 00")).toEqual({ ok: true, url: "https://wa.me/905320000000" });
    expect(whatsappHref("0044 7700 900123")).toEqual({ ok: true, url: "https://wa.me/447700900123" });
  });
  it("rejects numbers without country code", () => {
    expect(whatsappHref("0532 000 00 00").ok).toBe(false);
  });
  it("is used for the WhatsApp social field", () => {
    expect(resolveSocialUrl("whatsapp", "+1 555 010 0199")).toEqual({ ok: true, url: "https://wa.me/15550100199" });
    expect(resolveSocialUrl("whatsapp", "https://evil.example/").ok).toBe(false);
  });
});

describe("social links", () => {
  it.each([
    ["linkedin", "ayse-yilmaz", "https://www.linkedin.com/in/ayse-yilmaz"],
    ["linkedin", "https://www.linkedin.com/company/acme", "https://www.linkedin.com/company/acme"],
    ["linkedin", "tr.linkedin.com/in/ayse", "https://tr.linkedin.com/in/ayse"],
    ["github", "@octocat", "https://github.com/octocat"],
    ["github", "github.com/octocat", "https://github.com/octocat"],
    ["instagram", "john.doe", "https://www.instagram.com/john.doe/"],
    ["facebook", "https://facebook.com/acme.page", "https://facebook.com/acme.page"],
    ["x", "@jack", "https://x.com/jack"],
    ["x", "https://twitter.com/jack", "https://twitter.com/jack"],
    ["youtube", "@channel", "https://www.youtube.com/@channel"],
    ["youtube", "https://youtu.be/abc", "https://youtu.be/abc"],
    ["telegram", "@durov_x", "https://t.me/durov_x"],
    ["website", "me.dev", "https://me.dev/"],
  ] as const)("%s: %s", (id, input, url) => {
    expect(resolveSocialUrl(id, input)).toEqual({ ok: true, url });
  });

  it.each([
    ["linkedin", "https://evil.com/in/ayse"],
    ["linkedin", "https://linkedin.com.evil.com/in/x"],
    ["github", "javascript:alert(1)"],
    ["github", "https://github.com"],
    ["instagram", "data:text/html,x"],
    ["x", "@this_handle_is_far_too_long"],
    ["telegram", "@abc"],
    ["website", "javascript:alert(document.cookie)"],
    ["facebook", "https://facebook.com/"],
  ] as const)("rejects %s: %s", (id, input) => {
    expect(resolveSocialUrl(id, input).ok).toBe(false);
  });

  it("reports wrong-host links distinctly", () => {
    expect(resolveSocialUrl("github", "https://gitlab.com/x")).toEqual({ ok: false, reason: "host" });
  });
});
