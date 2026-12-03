/**
 * URL validation. Only explicitly allowed protocols are accepted for each
 * purpose; `javascript:`, `data:`, `blob:`, `file:`, `vbscript:` and every
 * other scheme are rejected.
 */

export type UrlFailure = "empty" | "invalid" | "protocol" | "host" | "credentials" | "tooLong";
export type UrlResult = { ok: true; url: string } | { ok: false; reason: UrlFailure };

export const MAX_URL_LENGTH = 2048;

const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
// Any whitespace or control character anywhere in the URL is rejected.
const FORBIDDEN_CHARS = /[\s\u0000-\u001F\u007F<>"`\\]/;
// A conventional DNS host name with at least one dot and an alphabetic TLD
// (IDN hosts are compared in their punycode form, which URL() produces).
const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

interface ParseOptions {
  /** Protocols allowed for this field, e.g. ["https:"]. */
  protocols: readonly ("https:" | "http:")[];
  /** Prepend https:// when the user omitted the scheme. */
  assumeHttps: boolean;
}

function parseUrl(input: string, options: ParseOptions): UrlResult {
  const raw = input.trim();
  if (raw.length === 0) return { ok: false, reason: "empty" };
  if (raw.length > MAX_URL_LENGTH) return { ok: false, reason: "tooLong" };
  if (FORBIDDEN_CHARS.test(raw)) return { ok: false, reason: "invalid" };

  let candidate = raw;
  const scheme = SCHEME.exec(raw);
  if (!scheme) {
    if (!options.assumeHttps) return { ok: false, reason: "protocol" };
    candidate = `https://${raw.replace(/^\/+/, "")}`;
  } else if (!/^https?:\/\//i.test(raw)) {
    // A scheme other than http(s):// — e.g. javascript:, data:, mailto:.
    return { ok: false, reason: "protocol" };
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if (!(options.protocols as readonly string[]).includes(url.protocol)) {
    return { ok: false, reason: "protocol" };
  }
  if (url.username || url.password) return { ok: false, reason: "credentials" };
  if (!HOSTNAME.test(url.hostname)) return { ok: false, reason: "host" };
  if (url.port && url.port !== "443" && url.port !== "80") return { ok: false, reason: "host" };

  const href = url.href;
  if (href.length > MAX_URL_LENGTH) return { ok: false, reason: "tooLong" };
  return { ok: true, url: href };
}

/** A website link: https or http, scheme optional (defaults to https). */
export function normalizeWebsiteUrl(input: string): UrlResult {
  return parseUrl(input, { protocols: ["https:", "http:"], assumeHttps: true });
}

/** A link that must be HTTPS (social profiles). Scheme optional. */
export function normalizeHttpsUrl(input: string): UrlResult {
  const result = parseUrl(input, { protocols: ["https:", "http:"], assumeHttps: true });
  if (!result.ok) return result;
  // Upgrade http:// to https:// for profile links on well-known platforms.
  return { ok: true, url: result.url.replace(/^http:/, "https:") };
}

/**
 * A remote image address. Must be an absolute https:// URL — the scheme is
 * never guessed, so the user always knows which host will be contacted.
 */
export function normalizeImageUrl(input: string): UrlResult {
  return parseUrl(input, { protocols: ["https:"], assumeHttps: false });
}

/** True when `hostname` equals `domain` or is a subdomain of it. */
export function hostMatches(hostname: string, domains: readonly string[]): boolean {
  const host = hostname.toLowerCase();
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

const EMAIL = /^[A-Za-z0-9.!#$%&*+/=?^_{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,63}$/;

export type EmailResult = { ok: true; email: string; href: string } | { ok: false; reason: "empty" | "invalid" };

/** Validate an e-mail address and build a safe mailto: link. */
export function normalizeEmail(input: string): EmailResult {
  const email = input.trim();
  if (email.length === 0) return { ok: false, reason: "empty" };
  if (email.length > 254 || !EMAIL.test(email)) return { ok: false, reason: "invalid" };
  const [local = ""] = email.split("@");
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return { ok: false, reason: "invalid" };
  }
  return { ok: true, email, href: `mailto:${email}` };
}
