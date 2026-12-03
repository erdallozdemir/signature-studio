import { expect } from "vitest";
import { DEFAULT_DESIGN, EMPTY_DETAILS, EMPTY_SOCIAL } from "@/lib/signature/defaults";
import type { GenerateOptions, SignatureInput } from "@/lib/signature/types";

export const FULL_DETAILS = {
  ...EMPTY_DETAILS,
  fullName: "Ayşe Yılmaz",
  jobTitle: "Head of Design",
  company: "Örnek Teknoloji A.Ş.",
  department: "Product",
  workPhone: "+90 212 555 01 23",
  mobilePhone: "+90 (532) 000-00-00",
  email: "ayse@example.com",
  website: "https://example.com/",
  address: "Levent Mah. 1\nİstanbul",
  tagline: "Design that ships",
  disclaimer: "Confidential.\nDo not forward.",
};

export function makeInput(overrides: Partial<SignatureInput> = {}): SignatureInput {
  return {
    details: { ...FULL_DETAILS },
    social: { ...EMPTY_SOCIAL, linkedin: "ayse-yilmaz", github: "octocat", whatsapp: "+90 532 000 00 00" },
    design: { ...DEFAULT_DESIGN },
    logo: { src: "https://cdn.example.com/logo.png", aspect: 3, kind: "remote" },
    photo: { src: "https://cdn.example.com/photo.png", aspect: 1, kind: "remote" },
    ...overrides,
  };
}

export const EXPORT_OPTIONS: GenerateOptions = {
  client: "gmail",
  labels: "en",
  iconBaseUrl: null,
  includeLocalImages: false,
};

/** Tags allowed in exported e-mail HTML. Anything else (script, style, svg, iframe, meta …) fails. */
const ALLOWED_TAGS = new Set(["table", "tbody", "tr", "td", "a", "img", "span", "br", "strong"]);

/** CSS that is unsupported or unsafe in e-mail signatures. */
const FORBIDDEN_CSS: [RegExp, string][] = [
  [/display\s*:\s*(flex|grid|inline-flex|inline-grid)/i, "flexbox/grid"],
  [/grid-|flex-|(^|;)\s*gap\s*:/i, "flex/grid property"],
  [/position\s*:/i, "positioning"],
  [/float\s*:/i, "float"],
  [/border-radius/i, "border-radius"],
  [/url\(/i, "CSS url()"],
  [/expression\(/i, "CSS expression"],
  [/@import|behavior\s*:/i, "CSS import/behavior"],
];

interface ParsedTag {
  tag: string;
  attrs: { name: string; value: string }[];
}

/** Parse opening tags and their attributes (the generator always double-quotes values). */
function parseTags(html: string): ParsedTag[] {
  return [...html.matchAll(/<([a-z0-9]+)((?:\s+[a-z-]+="[^"]*")*)\s*>/gi)].map((match) => ({
    tag: (match[1] ?? "").toLowerCase(),
    attrs: [...(match[2] ?? "").matchAll(/\s+([a-z-]+)="([^"]*)"/gi)].map((attr) => ({
      name: (attr[1] ?? "").toLowerCase(),
      value: attr[2] ?? "",
    })),
  }));
}

export function expectEmailSafe(html: string): void {
  // Every "<" must start a well-formed allowed tag; user text is always escaped.
  const opening = (html.match(/<(?!\/)/g) ?? []).length;
  const tags = parseTags(html);
  expect(tags.length, "malformed tag or unescaped '<' in output").toBe(opening);

  const styles: string[] = [];
  for (const { tag, attrs } of tags) {
    expect(ALLOWED_TAGS.has(tag), `disallowed tag <${tag}>`).toBe(true);
    for (const { name, value } of attrs) {
      expect(name.startsWith("on"), `event handler attribute ${name}`).toBe(false);
      expect(name, "class attribute (clients strip classes)").not.toBe("class");
      if (name === "href") expect(value, "href scheme").toMatch(/^(https?:\/\/|mailto:|tel:\+)/);
      if (name === "src") expect(value, "image src must be absolute https").toMatch(/^https:\/\//);
      expect(value, `dangerous scheme in ${name}`).not.toMatch(/^\s*(javascript|vbscript|data|blob|file):/i);
      if (name === "style") styles.push(value);
    }
    if (tag === "img") {
      const names = attrs.map((a) => a.name);
      expect(names, "img needs width, height and alt").toEqual(expect.arrayContaining(["width", "height", "alt"]));
    }
    if (tag === "table") {
      expect(attrs.find((a) => a.name === "role")?.value, "layout tables are presentational").toBe("presentation");
    }
  }
  const css = styles.join(";");
  for (const [pattern, name] of FORBIDDEN_CSS) {
    expect(pattern.test(css), `exported CSS contains ${name}`).toBe(false);
  }
}
