import type { DesignSettings, SignatureDetails, SocialLinks } from "./types";

/** Limits shared by the UI controls and the JSON schema. */
export const LIMITS = {
  nameSize: { min: 14, max: 28, step: 1 },
  fontSize: { min: 11, max: 16, step: 1 },
  logoWidth: { min: 40, max: 240, step: 2 },
  photoSize: { min: 40, max: 120, step: 2 },
  iconSize: { min: 16, max: 32, step: 2 },
  text: 120,
  address: 240,
  tagline: 160,
  disclaimer: 1200,
  url: 2048,
} as const;

export const DEFAULT_DESIGN: DesignSettings = {
  template: "classic",
  accentColor: "#1f5c4a",
  textColor: "#24231f",
  fontFamily: "arial",
  nameSize: 18,
  fontSize: 13,
  logoWidth: 120,
  photoSize: 80,
  iconSize: 20,
  photoShape: "circle",
  labelLanguage: "auto",
};

export const EMPTY_DETAILS: SignatureDetails = {
  fullName: "",
  jobTitle: "",
  company: "",
  department: "",
  workPhone: "",
  mobilePhone: "",
  email: "",
  website: "",
  address: "",
  tagline: "",
  disclaimer: "",
};

export const EMPTY_SOCIAL: SocialLinks = {
  linkedin: "",
  github: "",
  instagram: "",
  facebook: "",
  x: "",
  youtube: "",
  whatsapp: "",
  telegram: "",
  website: "",
};

/**
 * Example content shown on first visit so the preview is not empty. It is
 * clearly fictional and the user can clear it with one click.
 */
export const SAMPLE_DETAILS: SignatureDetails = {
  fullName: "Alex Morgan",
  jobTitle: "Product Designer",
  company: "Northwind Studio",
  department: "",
  workPhone: "+1 555 010 0199",
  mobilePhone: "",
  email: "alex@example.com",
  website: "example.com",
  address: "",
  tagline: "",
  disclaimer: "",
};
