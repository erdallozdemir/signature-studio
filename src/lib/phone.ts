/**
 * Phone number normalization to E.164 (`+<country code><number>`).
 *
 * The country code is never guessed: a number is only normalized when it
 * starts with `+` or the international `00` prefix. Numbers without a country
 * code are reported as `missingCountryCode` so the UI can guide the user.
 * This is a structural check (length, characters), not a full numbering-plan
 * validation.
 */

export type PhoneFailure = "empty" | "missingCountryCode" | "invalid";
export type PhoneResult =
  | { ok: true; e164: string; display: string }
  | { ok: false; reason: PhoneFailure };

const ALLOWED = /^[+\d\s().\-/]+$/;
export const MAX_PHONE_INPUT = 40;

export function normalizePhone(input: string): PhoneResult {
  const display = input.trim().replace(/\s+/g, " ");
  if (display.length === 0) return { ok: false, reason: "empty" };
  if (display.length > MAX_PHONE_INPUT || !ALLOWED.test(display)) return { ok: false, reason: "invalid" };

  // "+44 (0)20 ..." — the bracketed trunk prefix is not dialled internationally.
  const compact = display.replace(/\(0\)/g, "").replace(/[\s().\-/]/g, "");

  let digits: string;
  if (compact.startsWith("+")) {
    digits = compact.slice(1);
  } else if (compact.startsWith("00")) {
    digits = compact.slice(2);
  } else {
    const count = compact.replace(/\D/g, "").length;
    return { ok: false, reason: count >= 5 && /^\d+$/.test(compact) ? "missingCountryCode" : "invalid" };
  }

  // E.164: at most 15 digits, country codes never start with 0.
  if (!/^[1-9]\d{6,14}$/.test(digits)) return { ok: false, reason: "invalid" };
  return { ok: true, e164: `+${digits}`, display };
}

/** Build a `tel:` URI from a normalized number. */
export function telHref(e164: string): string {
  return `tel:${e164}`;
}

/** Build a WhatsApp click-to-chat link (https://wa.me/<digits>). */
export function whatsappHref(input: string): { ok: true; url: string } | { ok: false; reason: PhoneFailure } {
  const phone = normalizePhone(input);
  if (!phone.ok) return phone;
  return { ok: true, url: `https://wa.me/${phone.e164.slice(1)}` };
}
