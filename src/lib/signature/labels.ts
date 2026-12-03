import type { Locale } from "./types";

/** Labels that appear inside the generated signature itself. */
export interface SignatureLabels {
  phoneShort: string;
  mobileShort: string;
  emailShort: string;
  webShort: string;
  phone: string;
  mobile: string;
  email: string;
  web: string;
  website: string;
  logoAlt: (company: string) => string;
  photoAlt: (name: string) => string;
}

export const SIGNATURE_LABELS: Record<Locale, SignatureLabels> = {
  en: {
    phoneShort: "T",
    mobileShort: "M",
    emailShort: "E",
    webShort: "W",
    phone: "Phone",
    mobile: "Mobile",
    email: "Email",
    web: "Web",
    website: "Website",
    logoAlt: (company) => (company ? `${company} logo` : "Company logo"),
    photoAlt: (name) => name || "Profile photo",
  },
  tr: {
    phoneShort: "T",
    mobileShort: "C",
    emailShort: "E",
    webShort: "W",
    phone: "Telefon",
    mobile: "Cep",
    email: "E-posta",
    web: "Web",
    website: "Web sitesi",
    logoAlt: (company) => (company ? `${company} logosu` : "Şirket logosu"),
    photoAlt: (name) => name || "Profil fotoğrafı",
  },
};
