/**
 * HTML escaping helpers. Every piece of user-provided text that ends up in
 * generated signature HTML passes through one of these functions.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// C0 control characters (except tab/newline/CR), DEL, C1 controls and
// bidirectional override characters are removed from user text. They are
// invisible, can confuse email clients and are a known spoofing vector.
const UNSAFE_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;

/** Remove invisible control/bidi-override characters from user text. */
export function stripUnsafeChars(value: string): string {
  return value.replace(UNSAFE_CHARS, "");
}

/** Escape text for use inside an HTML element body. */
export function escapeHtml(value: string): string {
  return stripUnsafeChars(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

/** Escape a value for use inside a double-quoted HTML attribute. */
export function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/[\r\n\t]/g, " ");
}
