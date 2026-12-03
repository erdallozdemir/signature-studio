/**
 * Versioned settings file (JSON export/import and the optional local draft).
 *
 * The file contains text fields, social links, design settings and — only
 * when present — public HTTPS image URLs. It never contains local images,
 * Base64 data or blob: URLs.
 */
import { z } from "../zod";
import { DEFAULT_DESIGN, EMPTY_DETAILS, EMPTY_SOCIAL, LIMITS } from "../signature/defaults";
import { FONT_IDS, TEMPLATE_IDS, type DesignSettings, type SignatureDetails, type SocialLinks } from "../signature/types";
import { normalizeImageUrl } from "../security/url";

export const SETTINGS_FORMAT = "signature-studio/settings";
export const SETTINGS_VERSION = 1;
/** Hard cap on the size of an imported settings file. */
export const MAX_SETTINGS_BYTES = 64 * 1024;

const str = (max: number) => z.string().max(max);
const intIn = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const httpsImageUrl = z
  .string()
  .max(LIMITS.url)
  .refine((value) => normalizeImageUrl(value).ok, { message: "Image URL must be an absolute https:// address" });

const detailsSchema = z
  .strictObject({
    fullName: str(LIMITS.text),
    jobTitle: str(LIMITS.text),
    company: str(LIMITS.text),
    department: str(LIMITS.text),
    workPhone: str(40),
    mobilePhone: str(40),
    email: str(254),
    website: str(LIMITS.url),
    address: str(LIMITS.address),
    tagline: str(LIMITS.tagline),
    disclaimer: str(LIMITS.disclaimer),
  })
  .partial();

const socialSchema = z
  .strictObject({
    linkedin: str(LIMITS.url),
    github: str(LIMITS.url),
    instagram: str(LIMITS.url),
    facebook: str(LIMITS.url),
    x: str(LIMITS.url),
    youtube: str(LIMITS.url),
    whatsapp: str(40),
    telegram: str(LIMITS.url),
    website: str(LIMITS.url),
  })
  .partial();

const designSchema = z
  .strictObject({
    template: z.enum(TEMPLATE_IDS),
    accentColor: hex,
    textColor: hex,
    fontFamily: z.enum(FONT_IDS),
    nameSize: intIn(LIMITS.nameSize),
    fontSize: intIn(LIMITS.fontSize),
    logoWidth: intIn(LIMITS.logoWidth),
    photoSize: intIn(LIMITS.photoSize),
    iconSize: intIn(LIMITS.iconSize),
    photoShape: z.enum(["square", "circle"]),
    labelLanguage: z.enum(["auto", "en", "tr"]),
  })
  .partial();

const imagesSchema = z
  .strictObject({
    logoUrl: httpsImageUrl,
    photoUrl: httpsImageUrl,
  })
  .partial();

export const settingsSchema = z.strictObject({
  format: z.literal(SETTINGS_FORMAT),
  version: z.literal(SETTINGS_VERSION),
  exportedAt: z.string().max(40).optional(),
  details: detailsSchema,
  social: socialSchema,
  design: designSchema,
  images: imagesSchema.optional(),
});

export interface SettingsData {
  details: SignatureDetails;
  social: SocialLinks;
  design: DesignSettings;
  images: { logoUrl?: string; photoUrl?: string };
}

export type SettingsError = "tooLarge" | "notJson" | "wrongFormat" | "unsupportedVersion" | "invalid";
export type SettingsParseResult = { ok: true; data: SettingsData } | { ok: false; error: SettingsError };

export function serializeSettings(data: SettingsData, now = new Date()): string {
  const images: Record<string, string> = {};
  for (const key of ["logoUrl", "photoUrl"] as const) {
    const url = data.images[key];
    if (url && normalizeImageUrl(url).ok) images[key] = url;
  }
  const file = {
    format: SETTINGS_FORMAT,
    version: SETTINGS_VERSION,
    exportedAt: now.toISOString(),
    details: data.details,
    social: data.social,
    design: data.design,
    ...(Object.keys(images).length ? { images } : {}),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export function parseSettings(text: string): SettingsParseResult {
  if (new TextEncoder().encode(text).length > MAX_SETTINGS_BYTES) return { ok: false, error: "tooLarge" };

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "notJson" };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, error: "wrongFormat" };

  const record = raw as Record<string, unknown>;
  if (record.format !== SETTINGS_FORMAT) return { ok: false, error: "wrongFormat" };
  if (record.version !== SETTINGS_VERSION) return { ok: false, error: "unsupportedVersion" };

  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const value = parsed.data;
  return {
    ok: true,
    data: {
      details: { ...EMPTY_DETAILS, ...value.details },
      social: { ...EMPTY_SOCIAL, ...value.social },
      design: { ...DEFAULT_DESIGN, ...value.design, accentColor: (value.design.accentColor ?? DEFAULT_DESIGN.accentColor).toLowerCase(), textColor: (value.design.textColor ?? DEFAULT_DESIGN.textColor).toLowerCase() },
      images: { ...value.images },
    },
  };
}
