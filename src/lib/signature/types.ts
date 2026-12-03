/** Core data model for a signature. */

export const TEMPLATE_IDS = ["classic", "corporate", "minimal", "modern"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const FONT_IDS = ["arial", "helvetica", "verdana", "tahoma", "trebuchet", "georgia", "times"] as const;
export type FontId = (typeof FONT_IDS)[number];

export const SOCIAL_IDS = [
  "linkedin",
  "github",
  "instagram",
  "facebook",
  "x",
  "youtube",
  "whatsapp",
  "telegram",
  "website",
] as const;
export type SocialId = (typeof SOCIAL_IDS)[number];

export const DETAIL_FIELDS = [
  "fullName",
  "jobTitle",
  "company",
  "department",
  "workPhone",
  "mobilePhone",
  "email",
  "website",
  "address",
  "tagline",
  "disclaimer",
] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

export type SignatureDetails = Record<DetailField, string>;
export type SocialLinks = Record<SocialId, string>;

export type PhotoShape = "square" | "circle";
export type LabelLanguage = "auto" | "en" | "tr";
export type Locale = "en" | "tr";

export interface DesignSettings {
  template: TemplateId;
  accentColor: string;
  textColor: string;
  fontFamily: FontId;
  /** Name font size in px. */
  nameSize: number;
  /** Body font size in px. */
  fontSize: number;
  /** Logo display width in px. */
  logoWidth: number;
  /** Profile photo display size (width = height for local crops) in px. */
  photoSize: number;
  /** Social icon display size in px. */
  iconSize: number;
  photoShape: PhotoShape;
  /** Language of short labels inside the signature (Phone/Telefon …). */
  labelLanguage: LabelLanguage;
}

/** An image as seen by the signature generator. */
export interface SignatureImage {
  /** blob: URL for a processed local image, https: URL for a remote image. */
  src: string;
  /** width / height of the image as it will be displayed. */
  aspect: number;
  kind: "local" | "remote";
  /** True when the pixel data is already shaped (e.g. circular PNG). */
  shaped?: boolean;
}

export interface SignatureInput {
  details: SignatureDetails;
  social: SocialLinks;
  design: DesignSettings;
  logo: SignatureImage | null;
  photo: SignatureImage | null;
}

export type ClientVariant = "gmail" | "outlook";

export interface GenerateOptions {
  client: ClientVariant;
  /** Resolved language for in-signature labels. */
  labels: Locale;
  /**
   * Base URL that hosts social icon PNGs (no trailing slash). `null` renders
   * social links as text links.
   */
  iconBaseUrl: string | null;
  /** Include `kind: "local"` images (preview only — blob: URLs never export). */
  includeLocalImages: boolean;
  /** Replacement public HTTPS URLs for local images, used on export. */
  localImageOverrides?: Partial<Record<"logo" | "photo", string>>;
}

export type WarningCode =
  | "phoneMissingCountryCode"
  | "phoneInvalid"
  | "emailInvalid"
  | "urlInvalid"
  | "socialInvalid"
  | "localImageOmitted"
  | "socialAsText"
  | "gmailNearLimit"
  | "gmailOverLimit";

export interface SignatureWarning {
  code: WarningCode;
  /** The field or social id the warning relates to, if any. */
  field?: DetailField | SocialId | "logo" | "photo";
}

export interface GenerateResult {
  html: string;
  text: string;
  /** Character count of `html` (an estimate of what Gmail counts). */
  charCount: number;
  warnings: SignatureWarning[];
}
