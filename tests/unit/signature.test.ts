import { describe, expect, it } from "vitest";
import { buildIconCdnBase, exportIconBaseUrl } from "@/config/icons";
import { EMPTY_DETAILS, EMPTY_SOCIAL } from "@/lib/signature/defaults";
import { GMAIL_SIGNATURE_LIMIT, generateSignature, gmailLimitStatus, wrapHtmlDocument } from "@/lib/signature/generate";
import { css, el, text } from "@/lib/signature/html";
import { buildPreviewDocument } from "@/lib/signature/preview";
import { TEMPLATE_IDS, type SignatureImage, type TemplateId } from "@/lib/signature/types";
import { EXPORT_OPTIONS, expectEmailSafe, FULL_DETAILS, makeInput } from "./helpers";

const ICON_BASE = "https://cdn.jsdelivr.net/gh/owner/repo@0123456789abcdef0123456789abcdef01234567/public/icons/social";
const LOCAL_PHOTO: SignatureImage = { src: "blob:http://localhost/abc", aspect: 1, kind: "local", shaped: true };
const LOCAL_LOGO: SignatureImage = { src: "blob:http://localhost/def", aspect: 2.5, kind: "local" };

const imageScenarios = {
  none: { logo: null, photo: null },
  logoOnly: { logo: makeInput().logo, photo: null },
  photoOnly: { logo: null, photo: makeInput().photo },
  both: {},
} as const;

describe.each(TEMPLATE_IDS)("template %s", (template: TemplateId) => {
  const design = { ...makeInput().design, template };

  it.each(["gmail", "outlook"] as const)("produces safe, table-based %s HTML", (client) => {
    const result = generateSignature(makeInput({ design }), { ...EXPORT_OPTIONS, client, iconBaseUrl: ICON_BASE });
    expect(result.html).toMatch(/^<table role="presentation"/);
    expectEmailSafe(result.html);
    expect(result.html).toContain("Ayşe Yılmaz");
    expect(result.html).toContain('href="tel:+902125550123"');
    expect(result.html).toContain('href="mailto:ayse@example.com"');
    expect(result.charCount).toBe(result.html.length);
  });

  it.each(Object.entries(imageScenarios))("works with images: %s", (_name, images) => {
    const result = generateSignature(makeInput({ design, ...images }), EXPORT_OPTIONS);
    expectEmailSafe(result.html);
    const imgCount = (result.html.match(/<img/g) ?? []).length;
    const expected = ("logo" in images ? (images.logo ? 1 : 0) : 1) + ("photo" in images ? (images.photo ? 1 : 0) : 1);
    expect(imgCount).toBe(expected);
    // Text stays readable even when images don't load.
    expect(result.html.toLowerCase()).toContain("head of design");
    expect(result.html).toContain("ayse@example.com");
  });

  it("renders only the name when everything else is empty", () => {
    const result = generateSignature(
      makeInput({ design, details: { ...EMPTY_DETAILS, fullName: "Solo" }, social: EMPTY_SOCIAL, logo: null, photo: null }),
      EXPORT_OPTIONS,
    );
    expect(result.html).toContain("Solo");
    // No empty cells, stray separators or empty links.
    expect(result.html).not.toMatch(/<td[^>]*><\/td>/);
    expect(result.html).not.toContain("·");
    expect(result.html).not.toContain("<a");
    expect(result.text).toBe("Solo");
  });

  it("escapes hostile input everywhere", () => {
    const xss = `<img src=x onerror=alert(1)>"'><script>alert(1)</script>`;
    const result = generateSignature(
      makeInput({
        design,
        details: {
          ...FULL_DETAILS,
          fullName: xss,
          jobTitle: xss,
          company: xss,
          department: xss,
          address: xss,
          tagline: xss,
          disclaimer: xss,
          website: "javascript:alert(1)",
          email: `"><svg onload=alert(1)>@x.com`,
        },
        social: { ...EMPTY_SOCIAL, github: "javascript:alert(1)", linkedin: '"><script>' },
      }),
      EXPORT_OPTIONS,
    );
    expectEmailSafe(result.html);
    expect(result.html).not.toContain("<script");
    expect(result.html).not.toContain("<img src=x");
    expect(result.html).toContain("&lt;script&gt;");
    expect(result.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(["urlInvalid", "emailInvalid", "socialInvalid"]));
  });
});

describe("templates are genuinely different", () => {
  it("produce distinct markup structures", () => {
    const outputs = TEMPLATE_IDS.map(
      (template) => generateSignature(makeInput({ design: { ...makeInput().design, template } }), EXPORT_OPTIONS).html,
    );
    expect(new Set(outputs).size).toBe(4);
    const [classic, corporate, minimal, modern] = outputs as [string, string, string, string];
    expect(classic).toContain("border-left:2px solid");
    expect(corporate).toContain("border-top:3px solid");
    expect(modern).toContain(">Head of Design<"); // kept as typed
    expect(minimal).not.toMatch(/border-(left|top):/);
  });

  it("corporate uses the company name as a wordmark when there is no logo", () => {
    const html = generateSignature(makeInput({ design: { ...makeInput().design, template: "corporate" }, logo: null }), {
      ...EXPORT_OPTIONS,
      labels: "tr",
    }).html;
    // The wordmark is the company name exactly as typed.
    expect(html).toContain(">Örnek Teknoloji A.Ş.<");
  });

  it("minimal always uses text social links", () => {
    const html = generateSignature(makeInput({ design: { ...makeInput().design, template: "minimal" } }), {
      ...EXPORT_OPTIONS,
      iconBaseUrl: ICON_BASE,
    }).html;
    expect(html).not.toContain("/icons/social/");
    expect(html).toContain(">LinkedIn</a>");
  });
});

describe("client variants", () => {
  it("outlook adds Word-engine specific rules; gmail stays lean", () => {
    const input = makeInput();
    const gmail = generateSignature(input, { ...EXPORT_OPTIONS, client: "gmail" }).html;
    const outlook = generateSignature(input, { ...EXPORT_OPTIONS, client: "outlook" }).html;
    expect(outlook).toContain("mso-line-height-rule:exactly");
    expect(outlook).toContain("mso-table-lspace:0pt");
    expect(gmail).not.toContain("mso-");
    expect(gmail.length).toBeLessThan(outlook.length);
    expectEmailSafe(outlook);
  });

  it("images carry width/height attributes computed from the design", () => {
    const html = generateSignature(makeInput({ design: { ...makeInput().design, logoWidth: 150, photoSize: 64 } }), EXPORT_OPTIONS).html;
    expect(html).toContain('src="https://cdn.example.com/logo.png" width="150" height="50"');
    expect(html).toContain('src="https://cdn.example.com/photo.png" width="64" height="64"');
    expect(html).toContain('alt="Örnek Teknoloji A.Ş. logo"');
  });

  it("wraps a full document for .htm download", () => {
    const doc = wrapHtmlDocument("<table></table>", 'Ayşe <"x">');
    expect(doc).toMatch(/^<!DOCTYPE html>/);
    expect(doc).toContain("charset=utf-8");
    expect(doc).toContain("<title>Ayşe x</title>");
  });
});

describe("social icons", () => {
  it("render as 2x PNG image links when an icon host is configured", () => {
    const html = generateSignature(makeInput(), { ...EXPORT_OPTIONS, iconBaseUrl: ICON_BASE }).html;
    expect(html).toContain(`<img src="${ICON_BASE}/linkedin.png" width="20" height="20" alt="LinkedIn"`);
    expect(html).toContain('href="https://wa.me/905320000000"');
  });

  it("fall back to readable text links without an icon host", () => {
    const result = generateSignature(makeInput(), EXPORT_OPTIONS);
    expect(result.html).toContain(">GitHub</a>");
    expect(result.html).not.toContain(".png\" width=\"20\"");
    expect(result.warnings).toContainEqual({ code: "socialAsText" });
  });

  it("only listed platforms appear", () => {
    const html = generateSignature(makeInput({ social: { ...EMPTY_SOCIAL, github: "octocat" } }), EXPORT_OPTIONS).html;
    expect(html).toContain("GitHub");
    expect(html).not.toContain("LinkedIn");
    expect(html).not.toContain("WhatsApp");
  });

  it("the published icon host is jsDelivr pinned to a commit of this repository", () => {
    expect(exportIconBaseUrl()).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/gh\/erdallozdemir\/signature-studio@[0-9a-f]{40}\/public\/icons\/social$/);
  });

  it("CDN base requires an immutable 40-char commit SHA", () => {
    expect(buildIconCdnBase({ owner: "", repo: "", commit: "" })).toBeNull();
    expect(buildIconCdnBase({ owner: "me", repo: "signature-studio", commit: "main" })).toBeNull();
    expect(buildIconCdnBase({ owner: "me", repo: "signature-studio", commit: "v1.0.0" })).toBeNull();
    expect(buildIconCdnBase({ owner: "me", repo: "signature-studio", commit: "a".repeat(40) })).toBe(
      `https://cdn.jsdelivr.net/gh/me/signature-studio@${"a".repeat(40)}/public/icons/social`,
    );
  });
});

describe("local images", () => {
  it("are omitted from export (never a blob: URL) with a warning", () => {
    const result = generateSignature(makeInput({ logo: LOCAL_LOGO, photo: LOCAL_PHOTO }), EXPORT_OPTIONS);
    expect(result.html).not.toContain("blob:");
    expect(result.html).not.toContain("<img");
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        { code: "localImageOmitted", field: "logo" },
        { code: "localImageOmitted", field: "photo" },
      ]),
    );
    expectEmailSafe(result.html);
  });

  it("keep hosted images when local ones are dropped", () => {
    const result = generateSignature(makeInput({ photo: LOCAL_PHOTO }), EXPORT_OPTIONS);
    expect(result.html).toContain("https://cdn.example.com/logo.png");
    expect(result.html).not.toContain("blob:");
  });

  it("use the public URL the user provides", () => {
    const result = generateSignature(makeInput({ photo: LOCAL_PHOTO }), {
      ...EXPORT_OPTIONS,
      localImageOverrides: { photo: "https://me.example/photo.png" },
    });
    expect(result.html).toContain('src="https://me.example/photo.png"');
    expect(result.warnings.find((w) => w.code === "localImageOmitted")).toBeUndefined();
  });

  it("are shown in the in-app preview", () => {
    const result = generateSignature(makeInput({ photo: LOCAL_PHOTO }), { ...EXPORT_OPTIONS, includeLocalImages: true });
    expect(result.html).toContain('src="blob:http://localhost/abc"');
  });
});

describe("validation warnings", () => {
  it("phones without country code are shown as text but not linked", () => {
    const result = generateSignature(makeInput({ details: { ...FULL_DETAILS, workPhone: "0212 555 01 23" } }), EXPORT_OPTIONS);
    expect(result.html).toContain("0212 555 01 23");
    expect(result.html).not.toContain("tel:0212");
    expect(result.warnings).toContainEqual({ code: "phoneMissingCountryCode", field: "workPhone" });
  });
});

describe("Gmail character limit", () => {
  it("is well below the limit for a full signature", () => {
    const result = generateSignature(makeInput(), { ...EXPORT_OPTIONS, iconBaseUrl: ICON_BASE });
    expect(result.charCount).toBeLessThan(GMAIL_SIGNATURE_LIMIT * 0.6);
    expect(result.warnings.find((w) => w.code.startsWith("gmail"))).toBeUndefined();
  });

  it("classifies counts against the 10,000 limit", () => {
    expect(gmailLimitStatus(0)).toBe("ok");
    expect(gmailLimitStatus(8500)).toBe("ok");
    expect(gmailLimitStatus(8501)).toBe("near");
    expect(gmailLimitStatus(10_000)).toBe("near");
    expect(gmailLimitStatus(10_001)).toBe("over");
  });

  it("counts the exact generated HTML length and grows with content", () => {
    const short = generateSignature(makeInput({ details: { ...FULL_DETAILS, disclaimer: "" } }), EXPORT_OPTIONS);
    const long = generateSignature(makeInput({ details: { ...FULL_DETAILS, disclaimer: "x".repeat(1200) } }), EXPORT_OPTIONS);
    expect(short.charCount).toBe(short.html.length);
    expect(long.charCount - short.charCount).toBeGreaterThan(1200);
  });

  it("only gmail results report limit warnings", () => {
    const result = generateSignature(makeInput(), { ...EXPORT_OPTIONS, client: "outlook" });
    expect(result.warnings.find((w) => w.code.startsWith("gmail"))).toBeUndefined();
  });
});

describe("plain text", () => {
  it("lists every filled field with links", () => {
    const { text: plain } = generateSignature(makeInput(), EXPORT_OPTIONS);
    expect(plain.split("\n")).toEqual([
      "Ayşe Yılmaz",
      "Head of Design, Product",
      "Örnek Teknoloji A.Ş.",
      "Phone: +90 212 555 01 23",
      "Mobile: +90 (532) 000-00-00",
      "Email: ayse@example.com",
      "Web: https://example.com/",
      "Levent Mah. 1",
      "İstanbul",
      "LinkedIn: https://www.linkedin.com/in/ayse-yilmaz",
      "GitHub: https://github.com/octocat",
      "WhatsApp: https://wa.me/905320000000",
      "Design that ships",
      "",
      "Confidential.",
      "Do not forward.",
    ]);
  });

  it("uses Turkish labels when requested", () => {
    const { text: plain } = generateSignature(makeInput(), { ...EXPORT_OPTIONS, labels: "tr" });
    expect(plain).toContain("Telefon: +90 212 555 01 23");
    expect(plain).toContain("E-posta: ayse@example.com");
  });

  it("empty input produces empty output", () => {
    const result = generateSignature(makeInput({ details: EMPTY_DETAILS, social: EMPTY_SOCIAL, logo: null, photo: null }), EXPORT_OPTIONS);
    expect(result).toMatchObject({ html: "", text: "", charCount: 0 });
  });
});

describe("design values are sanitized", () => {
  it("rejects CSS injection through tampered design values", () => {
    const tampered = {
      ...makeInput().design,
      accentColor: "red;background:url(javascript:alert(1))",
      textColor: "#000000\"><script>",
      fontFamily: "arial;}</style><script>" as never,
      nameSize: Number.NaN,
      fontSize: 9999,
      template: "evil" as never,
    };
    const result = generateSignature(makeInput({ design: tampered }), EXPORT_OPTIONS);
    expectEmailSafe(result.html);
    expect(result.html).not.toContain("javascript");
    expect(result.html).toContain("font-size:16px"); // clamped to max
  });
});

describe("HTML builder guards", () => {
  it("throws on disallowed CSS properties and values", () => {
    expect(() => css({ position: "absolute" })).toThrow();
    expect(() => css({ color: "red;x:y" })).toThrow();
    expect(() => css({ color: "expression(alert(1))" })).toThrow();
  });
  it("throws on unsafe URLs and attributes", () => {
    expect(() => el("a", { href: "javascript:alert(1)" })).toThrow();
    expect(() => el("img", { src: "data:image/png;base64,AA" })).toThrow();
    expect(() => el("a", { onclick: "x" })).toThrow();
  });
  it("escapes text nodes", () => {
    expect(String(text("<b>"))).toBe("&lt;b&gt;");
  });
});

describe("preview document", () => {
  it("is locked down with a restrictive CSP and no script", () => {
    const doc = buildPreviewDocument("<table></table>", "dark", { greeting: "<b>Hi</b>", body: "x", closing: "y" });
    expect(doc).toContain("Content-Security-Policy");
    expect(doc).toContain("default-src 'none'");
    expect(doc).toContain('<base target="_blank">');
    expect(doc).toContain("&lt;b&gt;Hi&lt;/b&gt;");
    expect(doc).not.toContain("<script");
    expect(doc).toContain("#1f1f1f");
  });
});

describe("the e-mail safety checker itself", () => {
  it.each([
    ['<table role="presentation"><tbody><tr><td><script>alert(1)</script></td></tr></tbody></table>'],
    ['<table><tbody><tr><td>x</td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td style="display:flex">x</td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td><img src="data:image/png;base64,AA" width="1" height="1" alt=""></td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td><a href="javascript:alert(1)">x</a></td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td><img src="https://x.y/a.png" onerror="x" width="1" height="1" alt=""></td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td><img src="https://x.y/a.png"></td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td class="x">y</td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td><svg></svg></td></tr></tbody></table>'],
    ['<table role="presentation"><tbody><tr><td style="border-radius:50%">y</td></tr></tbody></table>'],
  ])("rejects %s", (html) => {
    expect(() => expectEmailSafe(html)).toThrow();
  });
});

describe("user text keeps the casing the user typed (no language guessing)", () => {
  const SAMPLES = [
    // Turkish
    { jobTitle: "Yazılım Mühendisi", company: "Örnek Teknoloji A.Ş." },
    { jobTitle: "İnsan Kaynakları Müdürü", company: "ışık iletişim" },
    { jobTitle: "Satış ve Pazarlama Direktörü", company: "Çağrı Gıda San. Tic. Ltd. Şti." },
    // English
    { jobTitle: "Head of Design", company: "Acme Inc." },
    { jobTitle: "iOS Engineer", company: "eBay" },
    { jobTitle: "VP, Engineering", company: "Müller Engineering GmbH" },
  ];
  const escape = (value: string) => value.replace(/&/g, "&amp;");

  for (const template of ["modern", "corporate", "classic", "minimal"] as const) {
    for (const labels of ["en", "tr"] as const) {
      it(`${template} with ${labels} labels renders title and company exactly as typed`, () => {
        for (const sample of SAMPLES) {
          const input = makeInput({ details: { ...FULL_DETAILS, ...sample }, design: { ...makeInput().design, template }, logo: null });
          for (const client of ["gmail", "outlook"] as const) {
            const { html, text } = generateSignature(input, { ...EXPORT_OPTIONS, client, labels });
            expect(html).toContain(escape(sample.jobTitle));
            expect(html).toContain(escape(sample.company));
            expect(text).toContain(sample.jobTitle);
            // Neither locale's uppercase form appears.
            for (const locale of ["en", "tr"]) {
              for (const value of [sample.jobTitle, sample.company]) {
                const upper = value.toLocaleUpperCase(locale);
                if (upper !== value) expect(html).not.toContain(escape(upper));
              }
            }
          }
        }
      });
    }
  }

  it("the app's own labels are still capitalised in the label language (Modern)", () => {
    const tr = generateSignature(makeInput({ design: { ...makeInput().design, template: "modern" } }), { ...EXPORT_OPTIONS, labels: "tr" }).html;
    expect(tr).toContain(">TELEFON<");
    expect(tr).toContain(">E-POSTA<");
    const en = generateSignature(makeInput({ design: { ...makeInput().design, template: "modern" } }), { ...EXPORT_OPTIONS, labels: "en" }).html;
    expect(en).toContain(">PHONE<");
  });
});
