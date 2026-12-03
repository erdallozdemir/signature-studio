/**
 * Builds the render context for templates: validates and resolves every
 * field (phones → E.164 tel: links, URLs → safe hrefs, social handles →
 * profile URLs), computes image dimensions and collects warnings.
 * Templates receive only already-validated values.
 */
import { mixHex, normalizeHex } from "../security/color";
import { normalizeEmail, normalizeWebsiteUrl } from "../security/url";
import { normalizePhone, telHref } from "../phone";
import { stripUnsafeChars } from "../security/escape";
import { DEFAULT_DESIGN, LIMITS } from "./defaults";
import { FONT_STACKS } from "./fonts";
import { SIGNATURE_LABELS, type SignatureLabels } from "./labels";
import { resolveSocialUrl, socialName } from "./social";
import {
  SOCIAL_IDS,
  type ClientVariant,
  type DesignSettings,
  type GenerateOptions,
  type Locale,
  type SignatureImage,
  type SignatureInput,
  type SignatureWarning,
  type SocialId,
} from "./types";

export interface ContactItem {
  kind: "phone" | "mobile" | "email" | "web";
  display: string;
  href: string | null;
}

export interface SocialItem {
  id: SocialId;
  name: string;
  url: string;
}

export interface ImageItem {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface RenderContext {
  client: ClientVariant;
  locale: Locale;
  design: DesignSettings;
  font: string;
  accent: string;
  text: string;
  muted: string;
  rule: string;
  labels: SignatureLabels;
  name: string;
  jobTitle: string;
  company: string;
  department: string;
  address: string;
  tagline: string;
  disclaimer: string;
  contacts: ContactItem[];
  socials: SocialItem[];
  iconBaseUrl: string | null;
  logo: ImageItem | null;
  photo: ImageItem | null;
  /** Link target for the logo (the website, when valid). */
  logoHref: string | null;
}

const clean = (value: string, max: number) =>
  stripUnsafeChars(value).replace(/\s+/g, " ").trim().slice(0, max);

const cleanMultiline = (value: string, max: number) =>
  stripUnsafeChars(value)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : min;

/** Re-validate design values so a tampered object can never inject CSS. */
export function sanitizeDesign(design: DesignSettings): DesignSettings {
  return {
    template: (["classic", "corporate", "minimal", "modern"] as const).includes(design.template)
      ? design.template
      : DEFAULT_DESIGN.template,
    accentColor: normalizeHex(design.accentColor) ?? DEFAULT_DESIGN.accentColor,
    textColor: normalizeHex(design.textColor) ?? DEFAULT_DESIGN.textColor,
    fontFamily: design.fontFamily in FONT_STACKS ? design.fontFamily : DEFAULT_DESIGN.fontFamily,
    nameSize: clamp(design.nameSize, LIMITS.nameSize),
    fontSize: clamp(design.fontSize, LIMITS.fontSize),
    logoWidth: clamp(design.logoWidth, LIMITS.logoWidth),
    photoSize: clamp(design.photoSize, LIMITS.photoSize),
    iconSize: clamp(design.iconSize, LIMITS.iconSize),
    photoShape: design.photoShape === "square" ? "square" : "circle",
    labelLanguage: ["auto", "en", "tr"].includes(design.labelLanguage) ? design.labelLanguage : "auto",
  };
}

function displayUrl(href: string): string {
  return href.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
}

function resolveImage(
  image: SignatureImage | null,
  role: "logo" | "photo",
  width: number,
  alt: string,
  options: GenerateOptions,
  warnings: SignatureWarning[],
): ImageItem | null {
  if (!image) return null;
  let src = image.src;
  if (image.kind === "local" && !options.includeLocalImages) {
    const override = options.localImageOverrides?.[role];
    if (!override) {
      warnings.push({ code: "localImageOmitted", field: role });
      return null;
    }
    src = override;
  }
  if (!/^(https:\/\/|blob:)/.test(src)) return null;
  const aspect = Number.isFinite(image.aspect) && image.aspect > 0 ? image.aspect : 1;
  const w = Math.round(width);
  const h = Math.max(1, Math.round(w / aspect));
  return { src, width: w, height: h, alt };
}

export function buildContext(input: SignatureInput, options: GenerateOptions): {
  ctx: RenderContext;
  warnings: SignatureWarning[];
} {
  const warnings: SignatureWarning[] = [];
  const design = sanitizeDesign(input.design);
  const labels = SIGNATURE_LABELS[options.labels];
  const d = input.details;

  const contacts: ContactItem[] = [];
  const addPhone = (field: "workPhone" | "mobilePhone", kind: "phone" | "mobile") => {
    const raw = clean(d[field], 40);
    if (!raw) return;
    const phone = normalizePhone(raw);
    if (phone.ok) {
      contacts.push({ kind, display: phone.display, href: telHref(phone.e164) });
    } else {
      // Still shown as text so the information is not lost, but not linked.
      warnings.push({
        code: phone.reason === "missingCountryCode" ? "phoneMissingCountryCode" : "phoneInvalid",
        field,
      });
      if (phone.reason === "missingCountryCode") contacts.push({ kind, display: raw, href: null });
    }
  };
  addPhone("workPhone", "phone");
  addPhone("mobilePhone", "mobile");

  const emailRaw = clean(d.email, 254);
  if (emailRaw) {
    const email = normalizeEmail(emailRaw);
    if (email.ok) contacts.push({ kind: "email", display: email.email, href: email.href });
    else warnings.push({ code: "emailInvalid", field: "email" });
  }

  let websiteHref: string | null = null;
  const websiteRaw = clean(d.website, LIMITS.url);
  if (websiteRaw) {
    const website = normalizeWebsiteUrl(websiteRaw);
    if (website.ok) {
      websiteHref = website.url;
      contacts.push({ kind: "web", display: displayUrl(website.url), href: website.url });
    } else {
      warnings.push({ code: "urlInvalid", field: "website" });
    }
  }

  const socials: SocialItem[] = [];
  for (const id of SOCIAL_IDS) {
    const raw = clean(input.social[id] ?? "", LIMITS.url);
    if (!raw) continue;
    const result = resolveSocialUrl(id, raw);
    if (result.ok) socials.push({ id, name: socialName(id, labels.website), url: result.url });
    else warnings.push({ code: "socialInvalid", field: id });
  }

  const iconBaseUrl = options.iconBaseUrl;
  if (socials.length > 0 && !iconBaseUrl) warnings.push({ code: "socialAsText" });

  const name = clean(d.fullName, LIMITS.text);
  const company = clean(d.company, LIMITS.text);
  const logo = resolveImage(input.logo, "logo", design.logoWidth, labels.logoAlt(company), options, warnings);
  const photo = resolveImage(input.photo, "photo", design.photoSize, labels.photoAlt(name), options, warnings);

  const text = design.textColor;
  return {
    warnings,
    ctx: {
      client: options.client,
      locale: options.labels,
      design,
      font: FONT_STACKS[design.fontFamily].stack,
      accent: design.accentColor,
      text,
      muted: mixHex(text, "#8a8a8a", 0.45),
      rule: mixHex(text, "#ffffff", 0.82),
      labels,
      name,
      jobTitle: clean(d.jobTitle, LIMITS.text),
      company,
      department: clean(d.department, LIMITS.text),
      address: cleanMultiline(d.address, LIMITS.address),
      tagline: clean(d.tagline, LIMITS.tagline),
      disclaimer: cleanMultiline(d.disclaimer, LIMITS.disclaimer),
      contacts,
      socials,
      iconBaseUrl,
      logo,
      photo,
      logoHref: websiteHref,
    },
  };
}
