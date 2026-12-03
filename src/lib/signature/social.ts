import { whatsappHref } from "../phone";
import { hostMatches, normalizeHttpsUrl, normalizeWebsiteUrl } from "../security/url";
import type { SocialId } from "./types";

interface PlatformRule {
  /** Brand name shown as text / alt text. */
  name: string;
  /** Accepted hosts for full URLs. */
  hosts: readonly string[];
  /** Accepted bare handle, e.g. "@octocat". */
  handle?: RegExp;
  /** Build a profile URL from a handle (without leading @). */
  fromHandle?: (handle: string) => string;
}

export const SOCIAL_PLATFORMS: Record<Exclude<SocialId, "whatsapp" | "website">, PlatformRule> = {
  linkedin: {
    name: "LinkedIn",
    hosts: ["linkedin.com"],
    handle: /^[a-z0-9][a-z0-9-]{1,99}$/i,
    fromHandle: (h) => `https://www.linkedin.com/in/${h}`,
  },
  github: {
    name: "GitHub",
    hosts: ["github.com"],
    handle: /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i,
    fromHandle: (h) => `https://github.com/${h}`,
  },
  instagram: {
    name: "Instagram",
    hosts: ["instagram.com"],
    handle: /^[a-z0-9._]{1,30}$/i,
    fromHandle: (h) => `https://www.instagram.com/${h}/`,
  },
  facebook: {
    name: "Facebook",
    hosts: ["facebook.com", "fb.com"],
    handle: /^[a-z0-9.]{5,50}$/i,
    fromHandle: (h) => `https://www.facebook.com/${h}`,
  },
  x: {
    name: "X",
    hosts: ["x.com", "twitter.com"],
    handle: /^[a-z0-9_]{1,15}$/i,
    fromHandle: (h) => `https://x.com/${h}`,
  },
  youtube: {
    name: "YouTube",
    hosts: ["youtube.com", "youtu.be"],
    handle: /^[a-z0-9._-]{3,30}$/i,
    fromHandle: (h) => `https://www.youtube.com/@${h}`,
  },
  telegram: {
    name: "Telegram",
    hosts: ["t.me", "telegram.me"],
    handle: /^[a-z][a-z0-9_]{4,31}$/i,
    fromHandle: (h) => `https://t.me/${h}`,
  },
};

export function socialName(id: SocialId, websiteLabel: string): string {
  if (id === "whatsapp") return "WhatsApp";
  if (id === "website") return websiteLabel;
  return SOCIAL_PLATFORMS[id].name;
}

export type SocialResult = { ok: true; url: string } | { ok: false; reason: "empty" | "invalid" | "host" };

function looksLikeUrl(value: string, rule: PlatformRule): boolean {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.includes("/")) return true;
  const host = value.toLowerCase().replace(/^www\./, "");
  return rule.hosts.includes(host);
}

/**
 * Turn the user's input (full URL or handle) into a safe profile URL for the
 * given platform. Unknown hosts are rejected so a "GitHub" link cannot point
 * somewhere else.
 */
export function resolveSocialUrl(id: SocialId, input: string): SocialResult {
  const value = input.trim();
  if (value.length === 0) return { ok: false, reason: "empty" };

  if (id === "whatsapp") {
    const result = whatsappHref(value);
    return result.ok ? result : { ok: false, reason: "invalid" };
  }

  if (id === "website") {
    const result = normalizeWebsiteUrl(value);
    return result.ok ? result : { ok: false, reason: "invalid" };
  }

  const rule = SOCIAL_PLATFORMS[id];
  const handle = value.replace(/^@/, "");
  if (!looksLikeUrl(value, rule) && rule.handle?.test(handle) && rule.fromHandle) {
    return { ok: true, url: rule.fromHandle(handle) };
  }

  const result = normalizeHttpsUrl(value);
  if (!result.ok) return { ok: false, reason: "invalid" };
  const url = new URL(result.url);
  if (!hostMatches(url.hostname, rule.hosts)) return { ok: false, reason: "host" };
  if (url.pathname === "/" || url.pathname === "") return { ok: false, reason: "invalid" };
  return { ok: true, url: result.url };
}
